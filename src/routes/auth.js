const { Router } = require('express');
const authController = require('../controllers/authController');

const router = Router();

// Stub — authentication handled by Supabase/Firebase in production
router.post('/login', authController.login);
router.post('/register', authController.register);
router.post('/logout', authController.logout);
router.post('/refresh', authController.refresh);

module.exports = router;
