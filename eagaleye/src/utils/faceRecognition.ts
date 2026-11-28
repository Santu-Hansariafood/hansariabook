export const captureFaceSnapshot = async (
  video: HTMLVideoElement,
): Promise<Blob> => {
  if (!video.videoWidth || !video.videoHeight) {
    throw new Error("The camera image is not ready. Reposition and try again.");
  }
  const scale = Math.min(
    1,
    960 / Math.max(video.videoWidth, video.videoHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to prepare the face scan image.");
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const snapshot = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Unable to prepare the face scan image."));
      },
      "image/jpeg",
      0.7,
    );
  });
  if (snapshot.size > 2 * 1024 * 1024) {
    throw new Error(
      "A face scan frame is too large to upload. Try again with a lower-resolution camera.",
    );
  }
  return snapshot;
};
