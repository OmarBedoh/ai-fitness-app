const { Router } = require('express');

const auth       = require('./auth');
const onboarding = require('./onboarding');
const plan       = require('./plan');
const checkIn    = require('./checkIn');
const coach      = require('./coach');
const form       = require('./form');
const mealPlan   = require('./mealPlan');
const billing    = require('./billing');

const router = Router();

router.use('/auth',      auth);
router.use('/onboarding', onboarding);
router.use('/plan',      plan);
router.use('/check-in',  checkIn);
router.use('/coach',     coach);
router.use('/form',      form);
router.use('/meal-plan', mealPlan);
router.use('/billing',   billing);

module.exports = router;
