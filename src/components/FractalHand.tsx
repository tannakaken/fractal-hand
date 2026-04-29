import { useRef, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

interface FractalHandProps {
  landmarks: any[]
  depth?: number
  maxDepth?: number
  scaleFactor?: number
  initialScale?: number
  showFlesh?: boolean
  seed?: number
}

const FINGER_GROUPS = [
  [0, 1, 2, 3, 4],     // Thumb
  [0, 5, 6, 7, 8],     // Index
  [0, 9, 10, 11, 12],  // Middle
  [0, 13, 14, 15, 16], // Ring
  [0, 17, 18, 19, 20]  // Pinky
]

const FINGERTIPS = [4, 8, 12, 16, 20]
const JOINTS_BEFORE_TIP = [3, 7, 11, 15, 19]

const Eye = ({ scale = 0.06 }: { scale?: number }) => {
  const ref = useRef<THREE.Group>(null)
  useFrame((state) => {
    if (ref.current) {
      // Look at camera
      ref.current.lookAt(0, 0, 5)
      // Slight jitter
      const t = state.clock.getElapsedTime()
      ref.current.position.x += Math.sin(t * 10) * 0.001
      ref.current.position.y += Math.cos(t * 11) * 0.001
    }
  })

  return (
    <group ref={ref} scale={scale} position={[0, 0, 0.1]}>
      <mesh>
        <sphereGeometry args={[1, 16, 16]} />
        <meshStandardMaterial color="white" />
      </mesh>
      <mesh position={[0, 0, 0.7]}>
        <sphereGeometry args={[0.5, 16, 16]} />
        <meshStandardMaterial color="black" />
      </mesh>
    </group>
  )
}

export const FractalHand = ({ 
  landmarks, 
  depth = 0, 
  maxDepth = 2, 
  scaleFactor = 0.5,
  initialScale = 1,
  showFlesh = true,
  seed = 123,
}: FractalHandProps) => {
  const groupRef = useRef<THREE.Group>(null)
  
  // Stable random values based on seed and depth
  const randomValues = useMemo(() => {
    const vals = []
    let s = seed + depth
    for (let i = 0; i < 21; i++) {
      s = (s * 9301 + 49297) % 233280
      vals.push(s / 233280)
    }
    return vals
  }, [seed, depth])

  const material = useMemo(() => {
    const color = new THREE.Color('#ff9988')
    if (depth % 2 === 0) color.lerp(new THREE.Color('#aa4433'), 0.3)
    else color.lerp(new THREE.Color('#7744aa'), 0.2)

    return new THREE.MeshStandardMaterial({
      color,
      roughness: 0.6,
      metalness: 0.1,
      emissive: new THREE.Color('#330000'),
      emissiveIntensity: 0.4,
    })
  }, [depth])

  const localPoints = useMemo(() => {
    if (!landmarks || landmarks.length === 0) return []
    const wrist = landmarks[0]
    return landmarks.map(lm => new THREE.Vector3(
      (wrist.x - lm.x) * 10,
      (wrist.y - lm.y) * 10,
      (wrist.z - lm.z) * 10
    ))
  }, [landmarks])

  const fingerCurves = useMemo(() => {
    if (localPoints.length === 0 || !showFlesh) return []
    return FINGER_GROUPS.map(indices => {
      const points = indices.map(idx => localPoints[idx])
      return new THREE.CatmullRomCurve3(points)
    })
  }, [localPoints, showFlesh])

  useFrame((state) => {
    if (!groupRef.current) return
    const t = state.clock.getElapsedTime()
    
    // Grotesque pulsating effect
    const pulse = 1 + Math.sin(t * 3 + depth + seed) * 0.1
    const currentScale = (depth === 0 ? initialScale : scaleFactor * (0.8 + randomValues[0] * 0.4))
    
    groupRef.current.scale.set(
      currentScale * pulse, 
      currentScale * (1/pulse), 
      currentScale * pulse
    )

    if (depth > 0) {
      // Wriggling
      groupRef.current.rotation.z = Math.sin(t * 2 + depth + seed) * 0.2
      groupRef.current.rotation.x = Math.cos(t * 1.5 + depth + seed) * 0.2
    }
  })

  if (localPoints.length === 0) return null

  return (
    <group ref={groupRef}>
      {/* Finger Tubes */}
      {showFlesh && fingerCurves.map((curve, i) => (
        <mesh key={`finger-${i}`}>
          <tubeGeometry args={[curve, 20, 0.1, 8, false]} />
          <primitive object={material} attach="material" />
        </mesh>
      ))}

      {/* Joints & Eyes */}
      {localPoints.map((p, i) => {
        // More eyes when not showing flesh (initial stage)
        const eyeProbability = showFlesh ? 0.15 : 0.4
        const hasEye = randomValues[i] < eyeProbability
        
        return (
          <group key={`joint-group-${i}`} position={p}>
            {showFlesh && (
              <mesh>
                <sphereGeometry args={[0.15, 16, 16]} />
                <primitive object={material} attach="material" />
              </mesh>
            )}
            {hasEye && <Eye scale={showFlesh ? 0.06 : 0.04} />}
          </group>
        )
      })}

      {/* Recursion */}
      {showFlesh && depth < maxDepth && FINGERTIPS.map((tipIdx, i) => {
        const tip = localPoints[tipIdx]
        const prevJoint = localPoints[JOINTS_BEFORE_TIP[i]]
        const direction = new THREE.Vector3().subVectors(tip, prevJoint).normalize()
        
        // Randomize connection angle
        const randomRot = new THREE.Euler(
          (randomValues[i] - 0.5) * 0.5,
          (randomValues[(i+1)%21] - 0.5) * 0.5,
          (randomValues[(i+2)%21] - 0.5) * 0.5
        )
        
        const quaternion = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          direction
        ).multiply(new THREE.Quaternion().setFromEuler(randomRot))

        return (
          <group 
            key={`child-${depth}-${tipIdx}`} 
            position={tip} 
            quaternion={quaternion}
          >
            <FractalHand 
              landmarks={landmarks} 
              depth={depth + 1} 
              maxDepth={maxDepth} 
              scaleFactor={scaleFactor}
              initialScale={initialScale}
              showFlesh={showFlesh}
              seed={seed + i + depth * 10}
            />
          </group>
        )
      })}
    </group>
  )
}
