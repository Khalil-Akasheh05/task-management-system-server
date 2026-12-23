// For routes where :id is a user id: it must be the logged-in user's own id
const OwnDataOnly = (req, res, next) => {
  if (String(req.user.id) !== req.params.id) {
    return res.status(403).json({ message: "Forbidden" });
  }
  next();
};

export default OwnDataOnly;
