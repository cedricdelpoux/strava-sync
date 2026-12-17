export const DEFAULT_PHOTO_SIZE = 1800

export const hasPhotos = ({total_photo_count: total, photo_count: count}) =>
  total > 0 || count > 0

// Strava keys a photo url by the size it was asked for
export const arePhotosDone = ({photos}, size = DEFAULT_PHOTO_SIZE) =>
  Array.isArray(photos) && photos.every(({urls}) => Boolean(urls?.[size]))
