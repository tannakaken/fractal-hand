import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

interface HandMeshProps {
  landmarks: any[] // MediaPipe landmarks
}

// MediaPipe hand connections
const CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],     // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],     // Index
  [0, 9], [9, 10], [10, 11], [11, 12], // Middle
  [0, 13], [13, 14], [14, 15], [15, 16], // Ring
  [0, 17], [17, 18], [18, 19], [19, 20], // Pinky
  [5, 9], [9, 13], [13, 17]           // Palm
]

export const HandMesh = ({ landmarks }: HandMeshProps) => {
  const groupRef = useRef<THREE.Group>(null)
  const linesRef = useRef<THREE.Group>(null)

  const spherePositions = useMemo(() => new Array(21).fill(new THREE.Vector3()), [])

  useFrame((state) => {
    if (!landmarks || !groupRef.current || !linesRef.current) return

    const { width, height } = state.viewport
    
    // Update sphere positions and store them
    groupRef.current.children.forEach((child, i) => {
      if (landmarks[i]) {
        const lm = landmarks[i]
        const x = (0.5 - lm.x) * width
        const y = (0.5 - lm.y) * height
        const z = -lm.z * width
        child.position.set(x, y, z)
        spherePositions[i].set(x, y, z)
      }
    })

    // Update lines
    linesRef.current.children.forEach((line: any, i) => {
      const [startIdx, endIdx] = CONNECTIONS[i]
      const start = spherePositions[startIdx]
      const end = spherePositions[endIdx]
      
      const direction = new THREE.Vector3().subVectors(end, start)
      const length = direction.length()
      
      line.scale.set(1, length, 1)
      line.position.copy(start).add(direction.multiplyScalar(0.5))
      line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
    })
  })

  return (
    <>
      <group ref={groupRef}>
        {Array.from({ length: 21 }).map((_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.08, 16, 16]} />
            <meshStandardMaterial color={i === 0 ? "orange" : "cyan"} />
          </mesh>
        ))}
      </group>
      <group ref={linesRef}>
        {CONNECTIONS.map((_, i) => (
          <mesh key={i}>
            <cylinderGeometry args={[0.02, 0.02, 1, 8]} />
            <meshStandardMaterial color="white" transparent opacity={0.6} />
          </mesh>
        ))}
      </group>
    </>
  )
}
