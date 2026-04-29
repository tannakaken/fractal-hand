import { useEffect, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import { FractalHand } from './components/FractalHand'
import './App.css'

function Scene({ landmarks, displayMode, scale }: { landmarks: any[], displayMode: 'none' | 'eyes' | 'fractal', scale: number }) {
  const { viewport } = useThree()
  
  if (landmarks.length === 0 || displayMode === 'none') return null

  const wrist = landmarks[0]
  // Convert MediaPipe coords to Three.js coords
  const x = (0.5 - wrist.x) * viewport.width
  const y = (0.5 - wrist.y) * viewport.height
  const z = -wrist.z * viewport.width

  // Estimate hand "size" to drive depth and scale
  // Distance from wrist (0) to middle finger base (9)
  const middleBase = landmarks[9]
  const handSize = Math.sqrt(
    Math.pow(wrist.x - middleBase.x, 2) +
    Math.pow(wrist.y - middleBase.y, 2) +
    Math.pow(wrist.z - middleBase.z, 2)
  )
  // Dynamic parameters based on hand size
  // handSize is typically 0.1 to 0.4 depending on distance
  const maxDepth = Math.floor(Math.max(0, (handSize - 0.1) * 15)) // 0 to 4-ish
  const baseScale = Math.min(0.6, 0.2 + (handSize * 0.5))

  return (
    <group position={[x, y, z]}>
      <FractalHand 
        landmarks={landmarks} 
        maxDepth={displayMode === 'fractal' ? maxDepth : 0} 
        scaleFactor={baseScale}
        showFlesh={displayMode === 'fractal'}
        initialScale={scale}
      />
    </group>
  )
}

function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [landmarks, setLandmarks] = useState<any[]>([])
  const [displayMode, setDisplayMode] = useState<'none' | 'eyes' | 'fractal'>('none')
  const scaleRef = useRef(0.001)
  const [showOverlay, setShowOverlay] = useState(true)
  const landmarkerRef = useRef<HandLandmarker | null>(null)
  const requestRef = useRef<number>(null)
  const detectionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasDetectedRef = useRef(false)

  useEffect(() => {
    async function init() {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        )
        landmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1
        })

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } }
        })
        
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play()
            animate()
          }
        }
      } catch (err) {
        console.error("Initialization error:", err)
        setError("初期化に失敗しました。")
      }
    }

    const animate = () => {
      if (videoRef.current && landmarkerRef.current) {
        const startTimeMs = performance.now()
        if (videoRef.current.currentTime !== -1) {
          const results = landmarkerRef.current.detectForVideo(videoRef.current, startTimeMs)
          if (results.landmarks && results.landmarks.length > 0) {
            const currentLandmarks = results.landmarks[0]
            setLandmarks(currentLandmarks)
            
            if (!hasDetectedRef.current) {
              hasDetectedRef.current = true
              setShowOverlay(false)
              setDisplayMode('eyes')
              
              detectionTimeoutRef.current = setTimeout(() => {
                setDisplayMode('fractal')
                let requestId: number = 0
                const growingUp = () => {
                  scaleRef.current = Math.min(1, scaleRef.current * 1.5)
                  if (scaleRef.current < 1) {
                    requestId = requestAnimationFrame(growingUp)
                  } else {
                    scaleRef.current = 1
                    cancelAnimationFrame(requestId)
                  }
                }
                growingUp()
              }, 2000)
            }
          } else {
            setLandmarks([])
          }
        }
      }
      requestRef.current = requestAnimationFrame(animate)
    }

    init()

    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current)
      if (detectionTimeoutRef.current) clearTimeout(detectionTimeoutRef.current)
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream
        stream.getTracks().forEach(track => track.stop())
      }
    }
  }, [])

  return (
    <div className="camera-container">
      {error && <div className="error-message">{error}</div>}
      
      {showOverlay && (
        <div className="overlay-message">
          手に何かついていますよ
        </div>
      )}

      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="fullscreen-video"
      />
      <div className="canvas-container">
        <Canvas camera={{ position: [0, 0, 5], fov: 75 }}>
          <ambientLight intensity={0.8} />
          <pointLight position={[10, 10, 10]} intensity={1.5} />
          <Scene landmarks={landmarks} displayMode={displayMode} scale={scaleRef.current} />
        </Canvas>
      </div>
    </div>
  )
}

export default App
