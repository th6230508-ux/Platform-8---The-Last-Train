import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCharacterModel } from '../game/models.ts';
import { CHARACTER_PRESETS } from '../shared/types.ts';

interface CharacterPreview3DProps {
  characterId: string;
}

export const CharacterPreview3D: React.FC<CharacterPreview3DProps> = ({ characterId }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 20);
    camera.position.set(0, 1.15, 2.75);
    camera.lookAt(0, 0.95, 0);

    const key = new THREE.DirectionalLight(0xffdfb8, 2.2);
    key.position.set(2.5, 4, 3);
    const rim = new THREE.DirectionalLight(0x6b8cae, 1.2);
    rim.position.set(-2.5, 3, -2);
    const hemi = new THREE.HemisphereLight(0x52637d, 0x1a1510, 0.7);
    scene.add(key, rim, hemi);

    // Subtle pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.72, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.65, metalness: 0.35 })
    );
    ped.position.y = -0.04;
    scene.add(ped);

    const preset = CHARACTER_PRESETS.find((c) => c.id === characterId) ?? CHARACTER_PRESETS[0];
    const rig = buildCharacterModel(preset);
    scene.add(rig.root);

    let frameId = 0;
    let last = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      rig.root.rotation.y += dt * 0.75;
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [characterId]);

  return <div ref={mountRef} className="w-full h-full min-h-[260px]" />;
};
