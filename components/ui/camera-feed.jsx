"use client";

import Script from "next/script";
import { useRef, useEffect, useState } from "react";

const LANDMARK_INDEX = {
  nose: 0,
  mouthLeft: 9,
  mouthRight: 10,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
};

const MONKEY_POSES = {
  idle: {
    id: "monkey_idle",
    label: "Monkey Idle",
    image: "/monkey_idle.webp",
  },
  eureka: {
    id: "monkey_eureka",
    label: "Monkey Eureka",
    image: "/monkey_eureka.jpeg",
  },
  shocked: {
    id: "monkey_shocked",
    label: "Monkey Shocked",
    image: "/monkey_shocked.webp",
  },
  think: {
    id: "monkey_think",
    label: "Monkey Think",
    image: "/monkey_think.jpg",
  },
};

const distance = (a, b) => {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  return Math.hypot(a.x - b.x, a.y - b.y);
};

const averagePoint = (a, b) => {
  if (!a || !b) return null;
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  };
};

const isVisible = (point) =>
  point &&
  (typeof point.visibility !== "number" || point.visibility > 0.5);

const clamp01 = (value) => Math.max(0, Math.min(1, value ?? 0));

const scoreAbove = (value, threshold, falloff = 0.2) => {
  if (!Number.isFinite(value)) return 0;
  return clamp01((value - threshold) / falloff);
};

const scoreBelow = (value, threshold, falloff = 0.2) => {
  if (!Number.isFinite(value)) return 0;
  return clamp01((threshold - value) / falloff);
};

const bandScore = (value, lower, upper, falloff = 0.15) => {
  if (!Number.isFinite(value)) return 0;
  if (value >= lower && value <= upper) return 1;
  if (value < lower) {
    return clamp01((value - lower) / falloff);
  }
  return clamp01((upper - value) / falloff);
};

const angle = (a, b, c) => {
  if (!a || !b || !c) return null;
  const ab = { x: a.x - b.x, y: a.y - b.y };
  const cb = { x: c.x - b.x, y: c.y - b.y };
  const dot = ab.x * cb.x + ab.y * cb.y;
  const magAB = Math.hypot(ab.x, ab.y);
  const magCB = Math.hypot(cb.x, cb.y);
  if (!magAB || !magCB) return null;
  const cos = dot / (magAB * magCB);
  return Math.acos(Math.max(-1, Math.min(1, cos)));
};

const getBodySize = (leftShoulder, rightShoulder) => {
  const d = distance(leftShoulder, rightShoulder);
  // Fallback if shoulders are not reliable
  return Number.isFinite(d) && d > 0 ? d : 0.25;
};

/**
 * Classify pose from Mediapipe landmarks.
 * Returns { id, label, image, confidence } or null.
 */
const classifyPose = (landmarks) => {
  if (!Array.isArray(landmarks) || landmarks.length < 17) return null;

  const nose = landmarks[LANDMARK_INDEX.nose];
  const mouth = averagePoint(
    landmarks[LANDMARK_INDEX.mouthLeft],
    landmarks[LANDMARK_INDEX.mouthRight],
  );
  const leftShoulder = landmarks[LANDMARK_INDEX.leftShoulder];
  const rightShoulder = landmarks[LANDMARK_INDEX.rightShoulder];
  const leftWrist = landmarks[LANDMARK_INDEX.leftWrist];
  const rightWrist = landmarks[LANDMARK_INDEX.rightWrist];
  const leftElbow = landmarks[LANDMARK_INDEX.leftElbow];
  const rightElbow = landmarks[LANDMARK_INDEX.rightElbow];
  const faceCenter = mouth && nose ? averagePoint(mouth, nose) : mouth ?? nose;
  const shoulderCenter =
    leftShoulder && rightShoulder ? averagePoint(leftShoulder, rightShoulder) : null;

  if (!nose || !faceCenter) return null;

  const bodySize = getBodySize(leftShoulder, rightShoulder);
  const leftHandVisible = isVisible(leftWrist);
  const rightHandVisible = isVisible(rightWrist);
  const bothHandsVisible = leftHandVisible && rightHandVisible;

  const leftHeight =
    leftHandVisible && leftShoulder
      ? (leftShoulder.y - leftWrist.y) / bodySize
      : Number.NEGATIVE_INFINITY;
  const rightHeight =
    rightHandVisible && rightShoulder
      ? (rightShoulder.y - rightWrist.y) / bodySize
      : Number.NEGATIVE_INFINITY;

  const leftRelax =
    leftHandVisible && leftShoulder
      ? (leftWrist.y - leftShoulder.y) / bodySize
      : Number.NEGATIVE_INFINITY;
  const rightRelax =
    rightHandVisible && rightShoulder
      ? (rightWrist.y - rightShoulder.y) / bodySize
      : Number.NEGATIVE_INFINITY;

  const leftFaceDist =
    leftHandVisible && faceCenter
      ? distance(leftWrist, faceCenter) / bodySize
      : Number.POSITIVE_INFINITY;
  const rightFaceDist =
    rightHandVisible && faceCenter
      ? distance(rightWrist, faceCenter) / bodySize
      : Number.POSITIVE_INFINITY;

  const handsDist =
    bothHandsVisible
      ? distance(leftWrist, rightWrist) / bodySize
      : Number.POSITIVE_INFINITY;

  const leftElbowAngle = angle(leftShoulder, leftElbow, leftWrist);
  const rightElbowAngle = angle(rightShoulder, rightElbow, rightWrist);
  const leftChestCenter =
    leftHandVisible && shoulderCenter
      ? Math.abs(leftWrist.x - shoulderCenter.x) / bodySize
      : Number.POSITIVE_INFINITY;
  const rightChestCenter =
    rightHandVisible && shoulderCenter
      ? Math.abs(rightWrist.x - shoulderCenter.x) / bodySize
      : Number.POSITIVE_INFINITY;

  const leftHighScore = scoreAbove(leftHeight, 0.12, 0.3);
  const rightHighScore = scoreAbove(rightHeight, 0.12, 0.3);
  const eurekaScore = Math.max(leftHighScore, rightHighScore);

  const leftFaceScore = scoreBelow(leftFaceDist, 0.55, 0.3);
  const rightFaceScore = scoreBelow(rightFaceDist, 0.55, 0.3);
  const avgFaceScore = (leftFaceScore + rightFaceScore) / 2;
  const handsCloseScore = scoreBelow(handsDist, 0.9, 0.35);

  const leftChestScore =
    leftHandVisible && leftRelax > 0
      ? bandScore(leftRelax, 0.08, 0.45, 0.2) *
        scoreBelow(leftChestCenter, 0.35, 0.2)
      : 0;
  const rightChestScore =
    rightHandVisible && rightRelax > 0
      ? bandScore(rightRelax, 0.08, 0.45, 0.2) *
        scoreBelow(rightChestCenter, 0.35, 0.2)
      : 0;

  const shockScore =
    leftChestScore > 0 &&
    rightChestScore > 0
      ? leftChestScore *
        rightChestScore *
        (0.5 + 0.5 * scoreBelow(handsDist, 0.75, 0.25)) *
        (1 - Math.min(1, Math.max(leftFaceScore, rightFaceScore) * 0.7))
      : 0;

  const leftRelaxScore = scoreAbove(leftRelax, 0.18, 0.35);
  const rightRelaxScore = scoreAbove(rightRelax, 0.18, 0.35);

  const leftElbowBentScore = scoreBelow(leftElbowAngle ?? Number.POSITIVE_INFINITY, 1.55, 0.45);
  const rightElbowBentScore = scoreBelow(rightElbowAngle ?? Number.POSITIVE_INFINITY, 1.55, 0.45);

  const leftShoulderBand = bandScore(leftHeight, -0.05, 0.12, 0.12);
  const rightShoulderBand = bandScore(rightHeight, -0.05, 0.12, 0.12);

  const thinkLeftScore =
    leftFaceScore > 0
      ? Math.max(
          0,
          leftFaceScore * 0.45 +
            leftElbowBentScore * 0.3 +
            leftShoulderBand * 0.25 -
            Math.max(0, rightFaceScore - 0.2) * 0.2,
        )
      : 0;
  const thinkRightScore =
    rightFaceScore > 0
      ? Math.max(
          0,
          rightFaceScore * 0.45 +
            rightElbowBentScore * 0.3 +
            rightShoulderBand * 0.25 -
            Math.max(0, leftFaceScore - 0.2) * 0.2,
        )
      : 0;
  const thinkScore = Math.max(thinkLeftScore, thinkRightScore);

  const idleScore =
    leftRelaxScore > 0 && rightRelaxScore > 0
      ? leftRelaxScore * rightRelaxScore * (1 - Math.max(leftFaceScore, rightFaceScore))
      : 0;

  const poseScores = [
    { id: "shocked", score: shockScore },
    { id: "eureka", score: eurekaScore },
    { id: "think", score: thinkScore },
    { id: "idle", score: idleScore },
  ];

  const best = poseScores.reduce(
    (acc, item) => (item.score > acc.score ? item : acc),
    { id: null, score: 0 },
  );

  if (!best.id || best.score < 0.25) {
    return null;
  }

  const confidence = 0.55 + Math.min(best.score, 1) * 0.4;
  return { ...MONKEY_POSES[best.id], confidence };
};
/**
 * Hook to smooth pose predictions over time so output doesn't flicker.
 * Stores last `windowSize` pose ids and emits the dominant one if it is
 * present in at least `minRatio` of frames.
 */
const useSmoothedPose = (prediction, windowSize = 10, minRatio = 0.6) => {
  const [smoothed, setSmoothed] = useState(null);
  const bufferRef = useRef([]);

  useEffect(() => {
    bufferRef.current.push(prediction ?? null);
    if (bufferRef.current.length > windowSize) {
      bufferRef.current.shift();
    }

    const stats = bufferRef.current.reduce((acc, pose) => {
      const id = pose?.id ?? null;
      if (!acc[id]) {
        acc[id] = { count: 0, candidate: null };
      }
      acc[id].count += 1;
      if (pose && (!acc[id].candidate || pose.confidence > acc[id].candidate.confidence)) {
        acc[id].candidate = pose;
      }
      return acc;
    }, {});

    const entries = Object.entries(stats).filter(
      ([poseId]) => poseId !== "null" && poseId !== null,
    );

    if (!entries.length) {
      setSmoothed(null);
      return;
    }

    entries.sort((a, b) => b[1].count - a[1].count);
    const [bestId, data] = entries[0];
    const ratio = data.count / bufferRef.current.length;

    if (ratio >= minRatio && data.candidate) {
      setSmoothed((prev) => {
        if (
          prev?.id === data.candidate.id &&
          Math.abs((prev?.confidence ?? 0) - (data.candidate.confidence ?? 0)) < 0.05
        ) {
          return prev;
        }
        return data.candidate;
      });
    } else if (bufferRef.current.length === windowSize) {
      setSmoothed((prev) => (prev ? null : prev));
    }
  }, [prediction, windowSize, minRatio]);

  return smoothed;
};

export function CameraFeed({ onPoseChange }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const metadataListenerAttachedRef = useRef(false);

  const [cameraLibReady, setCameraLibReady] = useState(false);
  const [poseLibReady, setPoseLibReady] = useState(false);
  const [drawingLibReady, setDrawingLibReady] = useState(false);
  const [prediction, setPrediction] = useState(null);

  const smoothedPose = useSmoothedPose(prediction);

  const constraints = {
    audio: false,
    video: true,
  };

  // Camera setup
  useEffect(() => {
    let activeStream;

    navigator.mediaDevices
      .getUserMedia(constraints)
      .then((stream) => {
        const videoTracks = stream.getVideoTracks();
        console.log("Got stream with constraints:", constraints);
        console.log(`Using video device: ${videoTracks[0].label}`);
        stream.onremovetrack = () => {
          console.log("Stream ended");
        };
        activeStream = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch((error) => {
        if (error.name === "OverconstrainedError") {
          const width = constraints.video?.width?.exact ?? "auto";
          const height = constraints.video?.height?.exact ?? "auto";
          console.error(
            `The requested resolution ${width}x${height}px is not supported by your device.`,
          );
        } else if (error.name === "NotAllowedError") {
          console.error(
            "You need to grant this page permission to access your camera.",
          );
        } else {
          console.error(`getUserMedia error: ${error.name}`, error);
        }
      });

    return () => {
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // Mediapipe setup
  useEffect(() => {
    if (
      !videoRef.current ||
      !canvasRef.current ||
      typeof window === "undefined" ||
      typeof window.Pose === "undefined" ||
      typeof window.Camera === "undefined" ||
      typeof window.drawConnectors === "undefined" ||
      typeof window.drawLandmarks === "undefined" ||
      typeof window.POSE_CONNECTIONS === "undefined" ||
      !cameraLibReady ||
      !poseLibReady ||
      !drawingLibReady
    ) {
      return undefined;
    }

    const PoseConstructor = window.Pose;
    const CameraConstructor = window.Camera;
    const drawConnectorsFn = window.drawConnectors;
    const drawLandmarksFn = window.drawLandmarks;
    const poseConnections = window.POSE_CONNECTIONS;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");

    // Sync canvas size to video once metadata is ready
    const syncCanvasSize = () => {
      if (!video.videoWidth || !video.videoHeight) return;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
    };

    if (video.readyState >= 2) {
      syncCanvasSize();
    } else if (!metadataListenerAttachedRef.current) {
      video.addEventListener("loadedmetadata", syncCanvasSize);
      metadataListenerAttachedRef.current = true;
    }

    const onResults = (results) => {
      if (!results.poseLandmarks) {
        setPrediction(null);
        return;
      }

      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (results.segmentationMask) {
        ctx.drawImage(results.segmentationMask, 0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = "source-in";
        ctx.fillStyle = "rgba(255, 255, 255, 0)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.globalCompositeOperation = "destination-atop";
        ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
      } else {
        ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);
      }

      ctx.globalCompositeOperation = "source-over";
      drawConnectorsFn(ctx, results.poseLandmarks, poseConnections, {
        color: "#ffffffff",
        lineWidth: 1,
      });
      drawLandmarksFn(ctx, results.poseLandmarks, {
        color: "#4ad5ffff",
        lineWidth: 0.2,
        radius: 1.5,
      });
      ctx.restore();

      const pose = classifyPose(results.poseLandmarks);
      setPrediction(pose);
    };

    const pose = new PoseConstructor({
      locateFile: (file) =>
        `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`,
    });

    pose.setOptions({
      modelComplexity: 1,
      smoothLandmarks: true,
      enableSegmentation: true,
      smoothSegmentation: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    pose.onResults(onResults);

    const camera = new CameraConstructor(video, {
      onFrame: async () => {
        if (videoRef.current) {
          await pose.send({ image: videoRef.current });
        }
      },
    });

    camera.start();

    return () => {
      if (metadataListenerAttachedRef.current) {
        video.removeEventListener("loadedmetadata", syncCanvasSize);
        metadataListenerAttachedRef.current = false;
      }
      camera.stop();
      pose.close();
    };
  }, [cameraLibReady, poseLibReady, drawingLibReady]);

  const lastPoseIdRef = useRef(undefined);

  useEffect(() => {
    if (!onPoseChange) return;
    const currentId = smoothedPose?.id ?? null;

    if (lastPoseIdRef.current === currentId) {
      return;
    }

    lastPoseIdRef.current = currentId;
    onPoseChange(smoothedPose);
  }, [smoothedPose, onPoseChange]);

  return (
    <>
      <div className="relative h-full w-full">
        <video
          ref={videoRef}
          className="absolute left-0 top-0 h-full w-full rounded-lg object-cover transform-gpu -scale-x-100"
          id="videoInput"
          autoPlay
          muted
        />
        <canvas
          ref={canvasRef}
          className="absolute left-0 top-0 h-full w-full rounded-lg transform-gpu -scale-x-100"
          id="canvasOutput"
        />
      </div>

      {/* Mediapipe scripts */}
      <Script
        src="https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js"
        crossOrigin="anonymous"
        strategy="afterInteractive"
        onLoad={() => setCameraLibReady(true)}
      />
      <Script
        src="https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils/drawing_utils.js"
        crossOrigin="anonymous"
        strategy="afterInteractive"
        onLoad={() => setDrawingLibReady(true)}
      />
      <Script
        src="https://cdn.jsdelivr.net/npm/@mediapipe/pose/pose.js"
        crossOrigin="anonymous"
        strategy="afterInteractive"
        onLoad={() => setPoseLibReady(true)}
      />
    </>
  );
}
