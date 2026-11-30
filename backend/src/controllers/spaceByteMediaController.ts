import type { Request, Response } from "express";
import {
  downloadSpaceByteImage,
  verifySpaceByteImageUrl,
} from "../services/spaceByteStorageService";

export const getSpaceByteMedia = async (req: Request, res: Response) => {
  const fileId =
    typeof req.params.fileId === "string" ? req.params.fileId : "";
  const mimeType = req.query.type;
  const expires = req.query.expires;
  const signature = req.query.signature;
  if (
    typeof mimeType !== "string" ||
    typeof expires !== "string" ||
    typeof signature !== "string" ||
    !verifySpaceByteImageUrl(fileId, mimeType, expires, signature)
  ) {
    res.status(404).json({
      success: false,
      message: "Image not found",
      statusCode: 404,
    });
    return;
  }
  const image = await downloadSpaceByteImage(fileId, mimeType);
  res
    .status(200)
    .set({
      "Cache-Control": "private, max-age=300",
      "Content-Type": mimeType,
      "X-Content-Type-Options": "nosniff",
    })
    .send(image);
};
