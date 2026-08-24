const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const facultyIdHeader = req.headers['x-faculty-id'];

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'quizx_super_secret_jwt_key_2026_faculty_auth');
      req.faculty = decoded;
      return next();
    } catch (error) {
      // Fall through to check x-faculty-id header if JWT verification failed or expired
    }
  }

  if (facultyIdHeader && facultyIdHeader.trim() !== '') {
    req.faculty = { id: facultyIdHeader.trim() };
    return next();
  }

  return res.status(401).json({ success: false, message: 'Access denied. Please log in as a Faculty member.' });
};

module.exports = authMiddleware;

