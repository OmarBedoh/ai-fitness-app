// tierGate middleware — factory function
// Enforces feature access by user tier, server-side only.
// Ref: rules/product.md → Feature Registry + Gate Logic

// Mirrors rules/product.md → Feature Registry exactly.
const FEATURE_REGISTRY = {
  onboarding:             { free: true,  mid: true,  premium: true  },
  static_plan:            { free: true,  mid: true,  premium: true  },
  calorie_estimate:       { free: true,  mid: true,  premium: true  },
  coach_chat_limited:     { free: false, mid: true,  premium: true  },
  meal_plan_basic:        { free: false, mid: true,  premium: true  },
  check_in:               { free: false, mid: true,  premium: true  },
  progression:            { free: false, mid: true,  premium: true  },
  coach_chat_unlimited:   { free: false, mid: false, premium: true  },
  meal_plan_full:         { free: false, mid: false, premium: true  },
  form_analysis:          { free: false, mid: false, premium: true  },
  progress_tracking:      { free: false, mid: false, premium: true  },
  deload_auto:            { free: false, mid: false, premium: true  }
};

const MINIMUM_TIER = {
  onboarding:             'free',
  static_plan:            'free',
  calorie_estimate:       'free',
  coach_chat_limited:     'mid',
  meal_plan_basic:        'mid',
  check_in:               'mid',
  progression:            'mid',
  coach_chat_unlimited:   'premium',
  meal_plan_full:         'premium',
  form_analysis:          'premium',
  progress_tracking:      'premium',
  deload_auto:            'premium'
};

const tierGate = (feature_id) => (req, res, next) => {
  const gate = FEATURE_REGISTRY[feature_id];

  if (!gate) {
    // Unknown feature — deny and log
    console.warn(`[tierGate] Unknown feature_id: ${feature_id}`);
    return res.status(403).json({
      error: 'feature_gated',
      feature: feature_id,
      required_tier: 'unknown',
      upgrade_url: '/upgrade'
    });
  }

  const userTier = req.user?.tier;

  if (!gate[userTier]) {
    return res.status(403).json({
      error: 'feature_gated',
      feature: feature_id,
      required_tier: MINIMUM_TIER[feature_id],
      upgrade_url: '/upgrade'
    });
  }

  next();
};

module.exports = tierGate;
