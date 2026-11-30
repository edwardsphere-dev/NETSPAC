import { useEffect, useRef, useState } from 'react'

export default function CameraCapture({ onCapture, onClose }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const [facing, setFacing] = useState('environment')
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function start() {
      setError('')
      setReady(false)
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop())
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
          setReady(true)
        }
      } catch (e) {
        setError('The camera could not be opened. Please allow camera access in your browser, and make sure no other app is using it.')
      }
    }

    start()
    return () => {
      cancelled = true
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop())
    }
  }, [facing])

  function take() {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const scale = Math.min(1, 1280 / video.videoWidth)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(video.videoWidth * scale)
    canvas.height = Math.round(video.videoHeight * scale)
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((blob) => { if (blob) onCapture(blob) }, 'image/jpeg', 0.85)
  }

  return (
    <div className="cam-overlay">
      <div className="cam-box">
        <strong>Take a photo</strong>
        {error ? (
          <p className="error">{error}</p>
        ) : (
          <video ref={videoRef} className="cam-video" playsInline muted />
        )}
        <div className="term-buttons" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn btn-primary" onClick={take} disabled={!ready}>Take photo</button>
          <button type="button" className="btn btn-light" onClick={() => setFacing(facing === 'environment' ? 'user' : 'environment')}>
            Switch camera
          </button>
          <button type="button" className="btn btn-light" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}