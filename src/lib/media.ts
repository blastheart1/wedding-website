/** Helpers for delivering media at a sensible size. Pure, so they can be tested. */

const CLOUDINARY_VIDEO = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.+)$/

/** Good-quality H.264, at most 1280 wide, no audio track: the background video is always muted. */
export const BACKGROUND_VIDEO_TRANSFORM = 'q_auto:good,w_1280,c_limit,vc_h264,ac_none'

/** For phones: 720 wide is plenty behind the dark overlay, and about a fifth of the weight (0.6 MB instead of 3.1 MB). */
export const PHONE_VIDEO_TRANSFORM = 'q_auto:eco,w_720,c_limit,vc_h264,ac_none'

/**
 * The address to use for a muted background video. A Cloudinary upload is
 * requested in a lighter form (a 20 MB original becomes about 3 MB); any
 * other address, or one that already carries a transformation, is used as it is.
 */
export function backgroundVideoUrl(url: string, phone = false): string {
  const match = CLOUDINARY_VIDEO.exec(url.trim())
  if (!match) return url
  const first = match[2].split('/')[0]
  // A version ("v1700000000") or a plain file name means no transformation has been applied yet.
  const untransformed = /^v\d+$/.test(first) || !first.includes('_') || first.includes('.')
  return untransformed ? `${match[1]}${phone ? PHONE_VIDEO_TRANSFORM : BACKGROUND_VIDEO_TRANSFORM}/${match[2]}` : url
}

/**
 * A still picture from the start of a Cloudinary video, shown while the video loads. Anything else
 * (another host, or an address that already carries a transformation) gets none and simply waits for the video.
 */
export function filmPosterUrl(url: string, startSeconds: number): string | undefined {
  const match = CLOUDINARY_VIDEO.exec(url.trim())
  if (!match) return undefined
  const first = match[2].split('/')[0]
  const untransformed = /^v\d+$/.test(first) || !first.includes('_') || first.includes('.')
  if (!untransformed) return undefined
  const start = Number.isFinite(startSeconds) && startSeconds > 0 ? startSeconds.toFixed(1) : '0'
  return `${match[1]}so_${start},w_720,c_limit,q_auto,f_jpg/${match[2].replace(/\.[a-z0-9]+$/i, '')}.jpg`
}
