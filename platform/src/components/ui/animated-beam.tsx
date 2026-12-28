"use client"

import { useEffect, useState, type RefObject } from "react"
import { motion, useReducedMotion } from "motion/react"

import { cn } from "@/lib/utils"

export interface AnimatedBeamProps {
  /** The class name for the component. */
  className?: string
  /** The container ref. */
  containerRef: RefObject<HTMLElement | null>
  /** The ref of the element from which the beam should start. */
  fromRef: RefObject<HTMLElement | null>
  /** The ref of the element to which the beam should end. */
  toRef: RefObject<HTMLElement | null>
  /** The curvature of the beam. */
  curvature?: number
  /** The color of the beam. */
  pathColor?: string
  /** The width of the beam. */
  pathWidth?: number
  /** The delay of the beam. */
  delay?: number
  /** The duration of the beam. */
  duration?: number
  /** The start x offset of the beam. */
  startXOffset?: number
  /** The start y offset of the beam. */
  startYOffset?: number
  /** The end x offset of the beam. */
  endXOffset?: number
  /** The end y offset of the beam. */
  endYOffset?: number
}

export const AnimatedBeam: React.FC<AnimatedBeamProps> = ({
  className,
  containerRef,
  fromRef,
  toRef,
  curvature = 0,
  duration = 5,
  delay = 0,
  pathColor = "gray",
  pathWidth = 2,
  startXOffset = 0,
  startYOffset = 0,
  endXOffset = 0,
  endYOffset = 0,
}) => {
  const prefersReducedMotion = useReducedMotion()
  const [pathD, setPathD] = useState("")
  const [svgDimensions, setSvgDimensions] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const updatePath = () => {
      if (containerRef.current && fromRef.current && toRef.current) {
        const containerRect = containerRef.current.getBoundingClientRect()
        const rectA = fromRef.current.getBoundingClientRect()
        const rectB = toRef.current.getBoundingClientRect()

        const svgWidth = containerRect.width
        const svgHeight = containerRect.height
        setSvgDimensions({ width: svgWidth, height: svgHeight })

        const startX =
          rectA.left - containerRect.left + rectA.width / 2 + startXOffset
        const startY =
          rectA.top - containerRect.top + rectA.height / 2 + startYOffset
        const endX =
          rectB.left - containerRect.left + rectB.width / 2 + endXOffset
        const endY =
          rectB.top - containerRect.top + rectB.height / 2 + endYOffset

        const controlY = startY - curvature
        const d = `M ${startX},${startY} Q ${
          (startX + endX) / 2
        },${controlY} ${endX},${endY}`
        setPathD(d)
      }
    }

    // Initialize ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
      updatePath()
    })

    // Observe the container element
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current)
    }

    // Call the updatePath initially to set the initial path
    updatePath()
    // Text shifts a little when the web font arrives.
    document.fonts.ready.then(updatePath)

    // Clean up the observer on component unmount
    return () => {
      resizeObserver.disconnect()
    }
  }, [
    containerRef,
    fromRef,
    toRef,
    curvature,
    startXOffset,
    startYOffset,
    endXOffset,
    endYOffset,
  ])

  return (
    <svg
      aria-hidden="true"
      fill="none"
      width={svgDimensions.width}
      height={svgDimensions.height}
      xmlns="http://www.w3.org/2000/svg"
      className={cn(
        "pointer-events-none absolute top-0 left-0 transform-gpu stroke-2",
        className
      )}
      viewBox={`0 0 ${svgDimensions.width} ${svgDimensions.height}`}
    >
      {/* Drawn once from start to end, then it stays. */}
      {pathD && (
        <motion.path
          d={pathD}
          stroke={pathColor}
          strokeWidth={pathWidth}
          strokeLinecap="round"
          initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: prefersReducedMotion ? 0 : duration, delay, ease: [0.65, 0, 0.35, 1] }}
        />
      )}
    </svg>
  )
}
