const router = require("express").Router();
const asyncHandler = require("../middleware/asyncHandler");
const { requireStaff } = require("../middleware/auth");
const content = require("../services/content.service");

router.get("/", asyncHandler(async (req, res) => res.json(await content.getRouteMaps())));

router.put(
  "/",
  requireStaff,
  asyncHandler(async (req, res) => res.json({ message: "Routes updated successfully!", routeMap: await content.saveRouteMaps(req.body) }))
);

module.exports = router;
