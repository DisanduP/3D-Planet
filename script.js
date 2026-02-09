(function () {
  var script = document.createElement("script");
  script.onload = function () {
    var stats = new Stats();
    document.body.appendChild(stats.dom);
    requestAnimationFrame(function loop() {
      stats.update();
      requestAnimationFrame(loop);
    });
  };
  script.src = "//rawgit.com/mrdoob/stats.js/master/build/stats.min.js";
  document.head.appendChild(script);
})();

const starCount = 300;
const moons = [];
const moonCount = 20;
const moonGeometries = [
  new THREE.SphereGeometry(0.5, 5, 5),
  new THREE.DodecahedronGeometry(0.6),
  new THREE.OctahedronGeometry(0.5),
  new THREE.BoxGeometry(0.5, 0.5, 0.5),
  new THREE.ConeGeometry(0.4, 0.8, 6)
];
let orbitSpeedFactor = 1;
const hoverZone = {
  xMin: 0,
  xMax: 1,
  yMin: 0.25,
  yMax: 0.75
};

const container = document.getElementById("space");
const lookTarget = new THREE.Vector3(0, 0, 0);
const defaultCameraPosition = new THREE.Vector3(10, 10, 40);

let scene, canvas, camera, renderer, planet;
let isPlanetRotating = true;
let isOrbitingPaused = false;
let hoveredMoon = null;
let focusedMoon = null;

function createScene() {
  const HEIGHT = window.innerHeight;
  const WIDTH = window.innerWidth;

  /**
   * Scene
   */
  scene = new THREE.Scene();
  scene.background = new THREE.Color("hsl(240, 40%, 8%)");
  scene.fog = new THREE.Fog("hsl(260, 100%, 97%)", 30, 80);

  /**
   * Camera
   */
  const fieldOfView = 45;
  const aspectRatio = WIDTH / HEIGHT;
  const nearArt = 0.1;
  const farArt = 1000;

  camera = new THREE.PerspectiveCamera(
    fieldOfView,
    aspectRatio,
    nearArt,
    farArt
  );
  camera.position.set(10, 10, 40); // x, y, z
  camera.lookAt(0, 0, 0);

  /**
   * Renderer
   */
  renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true
  });
  renderer.setSize(WIDTH, HEIGHT);
  renderer.shadowMap.enabled = true;

  canvas = renderer.domElement;
  container.appendChild(canvas);
}

function createLights() {
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x222233, 1.0);
  scene.add(hemiLight);

  const shadowLight = new THREE.DirectionalLight(0xffffff, 1.2);
  shadowLight.position.set(150, 200, 100);
  shadowLight.castShadow = true;
  shadowLight.shadow.bias = -0.0001;
  shadowLight.shadow.mapSize.width = 2048;
  shadowLight.shadow.mapSize.height = 2048;
  scene.add(shadowLight);

  const backLight = new THREE.DirectionalLight(0x99ccff, 0.5);
  backLight.position.set(-100, 200, -100);
  backLight.castShadow = false;
  scene.add(backLight);

  const fillGlow = new THREE.PointLight(0xffddbb, 1.5, 80, 2);
  fillGlow.position.set(10, 10, 10);
  scene.add(fillGlow);
}

function createStars(count = starCount) {
  const starGeometry = new THREE.BufferGeometry();
  const starMaterial = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.3
  });

  const positions = [];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [
      (Math.random() - 0.5) * 400,
      (Math.random() - 0.5) * 400,
      (Math.random() - 0.5) * 400
    ];
    positions.push(x, y, z);
  }

  starGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );

  const stars = new THREE.Points(starGeometry, starMaterial);
  scene.add(stars);
}

function createPlanet() {
  const planetGeometry = new THREE.SphereGeometry(5, 8, 8);
  const planetMaterial = new THREE.MeshStandardMaterial({
    color: 0x339999,
    flatShading: true
  });

  planet = new THREE.Mesh(planetGeometry, planetMaterial);
  planet.position.set(0, 0, 0);

  scene.add(planet);
}

function createMoons() {
  for (let i = 0; i < moonCount; i++) {
    const geometry = moonGeometries[i % moonGeometries.length]; // Rotate geometries
    const color = new THREE.Color(`hsl(${Math.random() * 360}, 60%, 85%)`);
    const material = new THREE.MeshStandardMaterial({
      color,
      flatShading: true,
      metalness: 0.1,
      roughness: 0.9
    });

    const moon = new THREE.Mesh(geometry, material);
    const scale = 0.8 + Math.random() * 0.7;
    moon.scale.set(scale, scale, scale);

    const radius = 7 + i * 0.6 + Math.random();
    const speed = 0.005 + Math.random() * 0.01;
    const angle = Math.random() * Math.PI * 2;

    moons.push({ mesh: moon, radius, speed, angle });
    scene.add(moon);
  }
}

function handleHoverScene() {
  canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();
    const relativeX = (event.clientX - rect.left) / rect.width;
    const relativeY = (event.clientY - rect.top) / rect.height;

    const inZone =
      relativeX >= hoverZone.xMin &&
      relativeX <= hoverZone.xMax &&
      relativeY >= hoverZone.yMin &&
      relativeY <= hoverZone.yMax;

    orbitSpeedFactor = inZone ? 0.2 : 1;
  });

  canvas.addEventListener("mouseleave", () => {
    orbitSpeedFactor = 1; // Restore speed
  });
}

function handleHoverMoon() {
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(moons.map((m) => m.mesh));

    if (intersects.length > 0) {
      const target = intersects[0].object;

      if (
        hoveredMoon &&
        hoveredMoon !== target &&
        hoveredMoon !== focusedMoon
      ) {
        // Smoothly fade out previous hovered moon
        gsap.to(hoveredMoon.material.emissive, {
          r: 0,
          g: 0,
          b: 0,
          duration: 0.3,
          ease: "power2.in"
        });
        gsap.to(hoveredMoon.material, {
          emissiveIntensity: 0,
          duration: 0.3,
          ease: "power2.in"
        });
      }

      hoveredMoon = target;

      if (hoveredMoon !== focusedMoon) {
        gsap.to(hoveredMoon.material.emissive, {
          r: hoveredMoon.material.color.r,
          g: hoveredMoon.material.color.g,
          b: hoveredMoon.material.color.b,
          duration: 0.3,
          ease: "power2.out"
        });
        gsap.to(hoveredMoon.material, {
          emissiveIntensity: 0.6,
          duration: 0.3,
          ease: "power2.out"
        });
      }
    } else if (hoveredMoon && hoveredMoon !== focusedMoon) {
      // Mouse left the moon — fade out
      gsap.to(hoveredMoon.material.emissive, {
        r: 0,
        g: 0,
        b: 0,
        duration: 0.3,
        ease: "power2.in"
      });
      gsap.to(hoveredMoon.material, {
        emissiveIntensity: 0,
        duration: 0.3,
        ease: "power2.in"
      });

      hoveredMoon = null;
    }
  });
}

function focusOnMoon(object) {
  if (focusedMoon === object) {
    document.getElementById("moon-info").classList.add("is-hidden");

    // Zoom out and reset view
    gsap.to(camera.position, {
      x: defaultCameraPosition.x,
      y: defaultCameraPosition.y,
      z: defaultCameraPosition.z,
      duration: 1.5,
      ease: "power2.inOut"
    });

    gsap.to(lookTarget, {
      x: 0,
      y: 0,
      z: 0,
      duration: 1.5,
      ease: "power2.inOut"
    });

    // Unfocus — smoothly remove shine
    gsap.to(focusedMoon.material.emissive, {
      r: 0,
      g: 0,
      b: 0,
      duration: 0.3,
      ease: "power2.in"
    });
    gsap.to(focusedMoon.material, {
      emissiveIntensity: 0,
      duration: 0.3,
      ease: "power2.in"
    });

    focusedMoon = null;
    isPlanetRotating = true;
    setTimeout(() => {
      isOrbitingPaused = false;
    }, 1000);
  } else {
    // Clear previous focused moon shine
    if (focusedMoon) {
      gsap.to(focusedMoon.material.emissive, {
        r: 0,
        g: 0,
        b: 0,
        duration: 0.3,
        ease: "power2.in"
      });
      gsap.to(focusedMoon.material, {
        emissiveIntensity: 0,
        duration: 0.3,
        ease: "power2.in"
      });
    }

    // Focused — keep moon glowing
    isOrbitingPaused = true;
    isPlanetRotating = false;
    focusedMoon = object;

    // Smoothly apply emissive glow
    gsap.to(focusedMoon.material.emissive, {
      r: focusedMoon.material.color.r,
      g: focusedMoon.material.color.g,
      b: focusedMoon.material.color.b,
      duration: 0.3,
      ease: "power2.out"
    });
    gsap.to(focusedMoon.material, {
      emissiveIntensity: 0.6,
      duration: 0.3,
      ease: "power2.out"
    });

    const target = object.position.clone();
    const direction = target.clone().normalize();

    const cameraTarget = new THREE.Vector3(
      direction.x * 15 + 5,
      direction.y * 15 + 4,
      direction.z * 15 + 5
    );

    gsap.to(camera.position, {
      x: cameraTarget.x,
      y: cameraTarget.y,
      z: cameraTarget.z,
      duration: 1.5,
      ease: "power2.inOut"
    });

    gsap.to(lookTarget, {
      x: target.x,
      y: target.y,
      z: target.z,
      duration: 1.5,
      ease: "power2.inOut"
    });

    // Show moon info
    setTimeout(() => {
      document.getElementById("moon-info").classList.remove("is-hidden");
    }, 1000);

    document.getElementById("moon__type").textContent = object.geometry.type;
    document.getElementById("moon__radius").textContent = moons
      .find((m) => m.mesh === object)
      .radius.toFixed(2);
    document.getElementById("moon__speed").textContent = moons
      .find((m) => m.mesh === object)
      .speed.toFixed(5);
  }
}

function handleFocusOnMoon(object) {
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  canvas.addEventListener("click", (event) => {
    // Normalize mouse coordinates (-1 to +1)
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(moons.map((m) => m.mesh));

    if (intersects.length > 0) {
      const clickedMoon = intersects[0].object;
      focusOnMoon(clickedMoon);
    }
  });
}

function animate() {
  requestAnimationFrame(animate);

  if (isPlanetRotating) {
    planet.rotation.y += 0.002;
  }

  if (!isOrbitingPaused) {
    moons.forEach((moon) => {
      moon.angle += moon.speed * orbitSpeedFactor;
      moon.mesh.position.set(
        Math.cos(moon.angle) * moon.radius,
        0,
        Math.sin(moon.angle) * moon.radius
      );
    });
  }

  camera.lookAt(lookTarget);
  renderer.render(scene, camera);
}

function init() {
  createScene();
  createLights();
  createStars();
  createPlanet();
  createMoons();
  handleHoverScene();
  handleHoverMoon();
  handleFocusOnMoon();

  animate();
}

window.addEventListener("load", init);
window.addEventListener("resize", () => {
  const HEIGHT = window.innerHeight;
  const WIDTH = window.innerWidth;

  camera.aspect = WIDTH / HEIGHT;
  camera.updateProjectionMatrix();
  renderer.setSize(WIDTH, HEIGHT);
});

function triggerGlitch() {
  document.querySelector("#rAnim").beginElement();
  document.querySelector("#gAnim").beginElement();
  document.querySelector("#bAnim").beginElement();

  const nextDelay = Math.random() * 2000;

  setTimeout(triggerGlitch, nextDelay);
}

// Start the first glitch
triggerGlitch();