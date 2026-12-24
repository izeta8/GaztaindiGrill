"use client"

import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

// Put in the userData of whatever the line must not go around, such as the labels.
export const NO_OUTLINE = { noOutline: true }

const LINE_WIDTH_PX = 1.5
const LINE_OPACITY = 0.2
// A faint blur past the line, so it does not end sharply against the page.
const SHADOW_WIDTH_PX = 10
const SHADOW_OPACITY = 0.15

const MASK_MATERIAL = new THREE.MeshBasicMaterial({ color: 'white', side: THREE.DoubleSide })

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`

const FRAGMENT_SHADER = `
  uniform sampler2D mask;
  uniform vec2 pixel;
  varying vec2 vUv;
  void main() {
    float around = 0.0;
    float blur = 0.0;
    for (int i = 0; i < 12; i++) {
      float angle = float(i) * 0.5235988;
      vec2 direction = vec2(cos(angle), sin(angle)) * pixel;
      around = max(around, texture2D(mask, vUv + direction * ${LINE_WIDTH_PX.toFixed(1)}).a);
      for (int ring = 1; ring <= 4; ring++) {
        blur += texture2D(mask, vUv + direction * ${SHADOW_WIDTH_PX.toFixed(1)} * float(ring) / 4.0).a / 48.0;
      }
    }
    float light = max(around * ${LINE_OPACITY.toFixed(2)}, blur * ${SHADOW_OPACITY.toFixed(2)});
    gl_FragColor = vec4(light * (1.0 - smoothstep(0.5, 1.0, texture2D(mask, vUv).a)));
  }
`

// A white line around the grill as the camera sees it. See-through parts get none, so in the
// position modal it marks the grill being moved. Its flat silhouette is drawn to a texture
// and the line goes behind everything else. A CSS drop-shadow on the canvas was simpler, but it
// also went around the labels and made the numbers hard to read.
export function GrillOutline() {
  const target = useMemo(() => new THREE.WebGLRenderTarget(1, 1, { samples: 4 }), [])
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      mask: { value: target.texture },
      pixel: { value: new THREE.Vector2() },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    // The first thing drawn on an empty canvas, so there is nothing to blend with.
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
  }), [target])

  useEffect(() => () => {
    target.dispose()
    material.dispose()
  }, [target, material])

  // Here and not in useFrame, so the silhouette has the pose and camera of this same frame.
  const drawSilhouette = (gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quad: THREE.Object3D) => {
    const size = gl.getDrawingBufferSize(new THREE.Vector2())
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y)
    material.uniforms.pixel.value.set(gl.getPixelRatio() / size.x, gl.getPixelRatio() / size.y)

    const hidden: THREE.Object3D[] = []
    scene.traverseVisible((object) => {
      const isSeeThrough = object instanceof THREE.Mesh && object.material.transparent
      if (object === quad || object.userData.noOutline || isSeeThrough) hidden.push(object)
    })
    hidden.forEach((object) => { object.visible = false })

    const previousTarget = gl.getRenderTarget()
    const previousOverride = scene.overrideMaterial
    const previousShadows = gl.shadowMap.autoUpdate
    scene.overrideMaterial = MASK_MATERIAL
    gl.shadowMap.autoUpdate = false
    gl.setRenderTarget(target)
    gl.clear()
    gl.render(scene, camera)
    gl.setRenderTarget(previousTarget)
    gl.shadowMap.autoUpdate = previousShadows
    scene.overrideMaterial = previousOverride

    hidden.forEach((object) => { object.visible = true })
  }

  return (
    <mesh
      material={material}
      renderOrder={-1}
      frustumCulled={false}
      onBeforeRender={function (this: THREE.Object3D, gl, scene, camera) { drawSilhouette(gl, scene, camera, this) }}
    >
      <planeGeometry args={[2, 2]} />
    </mesh>
  )
}
