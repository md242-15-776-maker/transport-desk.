/** Image uploads (staff only) and serving. */
const Media = require("../models/Media");
const AppError = require("../errors/AppError");
const { isObjectId } = require("../lib/validate");
const { detectImageType } = require("../lib/imageType");
const { scanImage } = require("../lib/imageScan");
const { attribution } = require("../lib/actor");

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_IMAGES = 500; // whole collection: stops a runaway script filling the database

async function saveImage(editor, buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw AppError.badRequest("Choose an image file to upload.");
  if (buffer.length > MAX_BYTES) throw AppError.badRequest("That image is too big. Please use one under 3 MB.");
  const contentType = detectImageType(buffer);
  if (!contentType) throw AppError.badRequest("Only PNG, JPG, GIF or WebP images can be uploaded.");
  const problem = scanImage(buffer, contentType);
  if (problem) {
    console.warn(`[upload refused] ${editor && editor.studentId}: ${problem}`); // reason stays in the server log only
    throw AppError.badRequest("That picture failed the safety check. Use a normal PNG, JPG, GIF or WebP exported from a photo app.");
  }
  if ((await Media.estimatedDocumentCount()) >= MAX_IMAGES) throw AppError.tooMany("The image library is full. Ask the Superadmin to clear old uploads.");
  const doc = await Media.create({ data: buffer, contentType, size: buffer.length, uploadedBy: attribution(editor) });
  return { url: "/api/v1/media/" + doc._id, size: doc.size, contentType };
}

async function getImage(id) {
  if (!isObjectId(id)) throw AppError.notFound("Image not found.");
  const doc = await Media.findById(id).lean();
  if (!doc) throw AppError.notFound("Image not found.");
  return { data: doc.data.buffer ? Buffer.from(doc.data.buffer) : Buffer.from(doc.data), contentType: doc.contentType };
}

module.exports = { saveImage, getImage, MAX_BYTES };
