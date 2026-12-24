"use client"

import * as THREE from 'three'

const OPACITY = 0.2

// The model's footprint, in the .glb's units.
const HALF_WIDTH = 2.13
const HALF_DEPTH = 1.23

// How far the shadow comes out in front of the grill.
const SPREAD = 0.7

// The size lives in the shader and not in the mesh, or Stage would count the shadow as part of
// the model and move everything to make room for it.
const VERTEX_SHADER = `
  varying vec2 vFloor;
  void main() {
    vFloor = position.xy * vec2(${HALF_WIDTH.toFixed(2)}, ${(HALF_DEPTH + SPREAD).toFixed(2)}) * 1000.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vFloor.x, 0.0, vFloor.y, 1.0);
  }
`

// It starts to fade well before the grill's sides, so it never sticks out at the corners.
const FRAGMENT_SHADER = `
  varying vec2 vFloor;
  void main() {
    float side = 1.0 - smoothstep(0.3, 1.0, abs(vFloor.x) / ${HALF_WIDTH.toFixed(2)});
    float front = 1.0 - smoothstep(-0.4, ${SPREAD.toFixed(2)}, abs(vFloor.y) - ${HALF_DEPTH.toFixed(2)});
    gl_FragColor = vec4(vec3(1.0), side * front * ${OPACITY.toFixed(2)});
  }
`

const MATERIAL = new THREE.ShaderMaterial({
  vertexShader: VERTEX_SHADER,
  fragmentShader: FRAGMENT_SHADER,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
})

// The white shadow under the grill in dark. drei's ContactShadows, used in light, was tried in
// white: it ended sharply and its width cannot be changed.
export function GrillFloorShadow() {
  return (
    <mesh material={MATERIAL} frustumCulled={false}>
      <planeGeometry args={[0.002, 0.002]} />
    </mesh>
  )
}
