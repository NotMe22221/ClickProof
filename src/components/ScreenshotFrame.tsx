import type { MouseEvent, ReactNode, Ref } from 'react'
import type { Screenshot } from '../lib/types'

interface Props {
  image: Screenshot
  alt: string
  imgRef?: Ref<HTMLImageElement>
  onLoad?: () => void
  onError?: () => void
  onImageClick?: (e: MouseEvent<HTMLImageElement>) => void
  /** Overlays are positioned with percentages, so they stretch with the image. */
  children?: ReactNode
  className?: string
}

/**
 * The image and its overlay share one box that is exactly the size of the image.
 * Every click and every overlay is measured against that box.
 */
export function ScreenshotFrame({ image, alt, imgRef, onLoad, onError, onImageClick, children, className }: Props) {
  return (
    <div className={`shot ${className ?? ''}`}>
      <img
        ref={imgRef}
        src={image.dataUrl}
        alt={alt}
        draggable={false}
        decoding="sync"
        // Holds the space until the image has loaded; after that the image's own shape wins ("auto").
        style={{ aspectRatio: `auto ${image.width} / ${image.height}` }}
        onLoad={onLoad}
        onError={onError}
        onClick={onImageClick}
      />
      {children}
    </div>
  )
}
