import * as THREE from 'three';

function init3DBackground() {
    const canvas = document.getElementById('three-canvas');
    if (!canvas) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050b14);
    scene.fog = new THREE.FogExp2(0x050b14, 0.008);

    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(5, 4, 8);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ canvas, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(window.devicePixelRatio);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x404060);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1);
    dirLight.position.set(2, 5, 3);
    scene.add(dirLight);
    const backLight = new THREE.PointLight(0x00ff88, 0.5);
    backLight.position.set(-2, 1, -3);
    scene.add(backLight);
    const fillLight = new THREE.PointLight(0x00b4d8, 0.3);
    fillLight.position.set(1, 2, 2);
    scene.add(fillLight);

    // Ground grid
    const gridHelper = new THREE.GridHelper(20, 20, 0x00ff88, 0x336633);
    gridHelper.position.y = -1.5;
    gridHelper.material.transparent = true;
    gridHelper.material.opacity = 0.3;
    scene.add(gridHelper);

    // Floating particles
    const particleCount = 800;
    const particlesGeometry = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
        particlePositions[i * 3] = (Math.random() - 0.5) * 30;
        particlePositions[i * 3 + 1] = (Math.random() - 0.5) * 8;
        particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 20 - 5;
    }
    particlesGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particlesMaterial = new THREE.PointsMaterial({ color: 0x00ff88, size: 0.05, transparent: true, opacity: 0.6 });
    const particles = new THREE.Points(particlesGeometry, particlesMaterial);
    scene.add(particles);
    // Rotating rings / toruses
    const ringGeometry = new THREE.TorusGeometry(1.2, 0.05, 64, 200);
    const ringMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff88, emissive: 0x006633, emissiveIntensity: 0.5 });
    const ring1 = new THREE.Mesh(ringGeometry, ringMaterial);
    ring1.position.y = 0.5;
    scene.add(ring1);

    const ringGeometry2 = new THREE.TorusGeometry(1.6, 0.04, 64, 200);
    const ringMaterial2 = new THREE.MeshStandardMaterial({ color: 0x00b4d8, emissive: 0x004466, emissiveIntensity: 0.4 });
    const ring2 = new THREE.Mesh(ringGeometry2, ringMaterial2);
    ring2.position.y = 0.2;
    ring2.rotation.x = Math.PI / 2;
    scene.add(ring2);

    // Central glowing sphere
    const coreGlow = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 32, 32),
        new THREE.MeshStandardMaterial({ color: 0x00ff88, emissive: 0x00ff88, emissiveIntensity: 0.8, metalness: 0.8, roughness: 0.2 })
    );
    coreGlow.position.y = 0;
    scene.add(coreGlow);

    // Floating cubes around
    const cubes = [];
    for (let i = 0; i < 30; i++) {
        const size = 0.08 + Math.random() * 0.1;
        const cubeMat = new THREE.MeshStandardMaterial({ color: Math.random() > 0.7 ? 0x00ff88 : 0x00b4d8, emissive: 0x224422, emissiveIntensity: 0.3 });
        const cube = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), cubeMat);
        cube.userData = {
            radius: 2 + Math.random() * 2,
            speed: 0.5 + Math.random() * 1,
            angle: Math.random() * Math.PI * 2,
            yOffset: (Math.random() - 0.5) * 2
        };
        scene.add(cube);
        cubes.push(cube);
    }

    // Animation
    let time = 0;
    function animate() {
        requestAnimationFrame(animate);
        time += 0.012;

        ring1.rotation.x = time * 0.5;
        ring1.rotation.z = time * 0.3;
        ring2.rotation.y = time * 0.4;
        ring2.rotation.x = Math.sin(time * 0.5) * 0.5;

        coreGlow.scale.setScalar(1 + Math.sin(time * 5) * 0.05);

        particles.rotation.y = time * 0.05;
        particles.rotation.x = Math.sin(time * 0.2) * 0.1;

        cubes.forEach((cube) => {
            const data = cube.userData;
            const angle = data.angle + time * data.speed * 0.5;
            cube.position.x = Math.cos(angle) * data.radius;
            cube.position.z = Math.sin(angle) * data.radius;
            cube.position.y = Math.sin(angle * 2) * 0.8 + data.yOffset;
            cube.rotation.x = time * 1.5;
            cube.rotation.y = time * 2;
        });

        camera.position.x = 5 + Math.sin(time * 0.2) * 0.3;
        camera.position.y = 4 + Math.cos(time * 0.3) * 0.2;
        camera.lookAt(0, 0.5, 0);

        renderer.render(scene, camera);
    }

    animate();

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });
}

init3DBackground(); 