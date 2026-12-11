/**
 * NammaMayur Canonical Image Resolution & Normalization Layer
 * 100% Deterministic, Category-Aware & Production-Hardened
 *
 * Guarantees:
 * 1. Every merchant/restaurant card resolves its authentic uploaded banner/cover image.
 * 2. Never reuses a generic global placeholder when a valid merchant image exists.
 * 3. Normalizes all legacy field variations (banner, bannerImage, bannerUrl, coverImage,
 *    businessImage, storeImage, image, imageUrl, logo).
 * 4. Dual ESM/CJS compatibility.
 */

const CATEGORY_FALLBACK_IMAGES = {
  'Hardware & Tools': 'https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?auto=format&fit=crop&w=800&q=75',
  'Electricals': 'https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?auto=format&fit=crop&w=800&q=75',
  'Bakery & Confectionery': 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=75',
  'Bakery & Sweets': 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&q=75',
  'Clothing & Fashion': 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=75',
  'Fashion & Garments': 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=75',
  'Footwear & Accessories': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=75',
  'Footwear': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=75',
  'Electronics & Mobiles': 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=800&q=75',
  'Mobiles & Tech': 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=75',
  'Grocery & Supermarket': 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=800&q=75',
  'Daily Kirana & Provisions': 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=75',
  'Supermarket': 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=800&q=75',
  'Gift Shop & Toys': 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=800&q=75',
  'Novelties & Gifts': 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=800&q=75',
  'Stationery & Books': 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=75',
  'Books & Stationery': 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=800&q=75',
  'Fresh Chicken': 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=800&q=75',
  'Fresh Mutton': 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=800&q=75',
  'Fish & Seafood': 'https://images.unsplash.com/photo-1534948216015-843149f72be3?auto=format&fit=crop&w=800&q=75',
  'Farm Fresh Eggs': 'https://images.unsplash.com/photo-1516467508483-a7212febe31a?auto=format&fit=crop&w=800&q=75',
  'Meat & Eggs': 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=800&q=75',
  'FOOD': 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=75',
  'Restaurant': 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=800&q=75',
  'Cafe': 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=75',
  'Default': 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=800&q=75',
};

/**
 * Validates whether a given string is a usable, non-empty image URI
 */
function isValidImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.length < 5) return false;
  return trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:') || trimmed.startsWith('blob:');
}

/**
 * Retrieves the most relevant category-specific fallback image
 */
function getCategoryFallbackImage(categoryOrBusinessType) {
  if (!categoryOrBusinessType) return CATEGORY_FALLBACK_IMAGES.Default;
  const cat = String(categoryOrBusinessType).trim();

  if (CATEGORY_FALLBACK_IMAGES[cat]) {
    return CATEGORY_FALLBACK_IMAGES[cat];
  }

  // Substring / keyword fuzzy match
  const lower = cat.toLowerCase();
  if (lower.includes('hardware') || lower.includes('tool') || lower.includes('electric')) {
    return CATEGORY_FALLBACK_IMAGES['Hardware & Tools'];
  }
  if (lower.includes('bake') || lower.includes('sweet') || lower.includes('cake') || lower.includes('pastry')) {
    return CATEGORY_FALLBACK_IMAGES['Bakery & Sweets'];
  }
  if (lower.includes('cloth') || lower.includes('fashion') || lower.includes('garment') || lower.includes('wear')) {
    return CATEGORY_FALLBACK_IMAGES['Clothing & Fashion'];
  }
  if (lower.includes('footwear') || lower.includes('shoe') || lower.includes('sandal') || lower.includes('chappal')) {
    return CATEGORY_FALLBACK_IMAGES['Footwear & Accessories'];
  }
  if (lower.includes('electronic') || lower.includes('mobile') || lower.includes('phone') || lower.includes('laptop')) {
    return CATEGORY_FALLBACK_IMAGES['Electronics & Mobiles'];
  }
  if (lower.includes('groc') || lower.includes('kirana') || lower.includes('supermarket') || lower.includes('provis')) {
    return CATEGORY_FALLBACK_IMAGES['Grocery & Supermarket'];
  }
  if (lower.includes('gift') || lower.includes('toy') || lower.includes('novelty')) {
    return CATEGORY_FALLBACK_IMAGES['Gift Shop & Toys'];
  }
  if (lower.includes('book') || lower.includes('station') || lower.includes('pen') || lower.includes('xerox')) {
    return CATEGORY_FALLBACK_IMAGES['Stationery & Books'];
  }
  if (lower.includes('chicken') || lower.includes('mutton') || lower.includes('meat') || lower.includes('fish') || lower.includes('egg')) {
    return CATEGORY_FALLBACK_IMAGES['Meat & Eggs'];
  }
  if (lower.includes('rest') || lower.includes('food') || lower.includes('hotel') || lower.includes('biryani') || lower.includes('dine')) {
    return CATEGORY_FALLBACK_IMAGES['Restaurant'];
  }
  if (lower.includes('cafe') || lower.includes('coffee') || lower.includes('tea') || lower.includes('juice')) {
    return CATEGORY_FALLBACK_IMAGES['Cafe'];
  }

  return CATEGORY_FALLBACK_IMAGES.Default;
}

/**
 * Resolves the primary Banner Image for any merchant, shop, or restaurant
 * Follows strict priority order:
 * 1. merchant.banner
 * 2. merchant.bannerImage
 * 3. merchant.bannerUrl
 * 4. merchant.coverImage
 * 5. merchant.businessImage
 * 6. merchant.storeImage
 * 7. merchant.image
 * 8. merchant.imageUrl
 * 9. merchant.logo
 * 10. Contextual Category Fallback
 */
function resolveMerchantBannerImage(merchant) {
  if (!merchant) return CATEGORY_FALLBACK_IMAGES.Default;

  const candidates = [
    merchant.banner,
    merchant.bannerImage,
    merchant.bannerUrl,
    merchant.coverImage,
    merchant.businessImage,
    merchant.storeImage,
    merchant.image,
    merchant.imageUrl,
    merchant.logo,
  ];

  for (const c of candidates) {
    if (isValidImageUrl(c)) {
      return c.trim();
    }
  }

  const categoryContext = merchant.category || merchant.businessType || merchant.type;
  return getCategoryFallbackImage(categoryContext);
}

/**
 * Resolves the Logo / Avatar image for any merchant
 */
function resolveMerchantLogoImage(merchant) {
  if (!merchant) return CATEGORY_FALLBACK_IMAGES.Default;

  const candidates = [
    merchant.logo,
    merchant.logoUrl,
    merchant.logoImage,
    merchant.avatar,
    merchant.image,
    merchant.imageUrl,
    merchant.banner,
    merchant.bannerImage,
  ];

  for (const c of candidates) {
    if (isValidImageUrl(c)) {
      return c.trim();
    }
  }

  const categoryContext = merchant.category || merchant.businessType || merchant.type;
  return getCategoryFallbackImage(categoryContext);
}

/**
 * Normalizes all image fields on a merchant record to guarantee every UI component
 * receives the exact real image regardless of which legacy property it accesses.
 */
function normalizeMerchantImages(merchant) {
  if (!merchant) return merchant;

  const bannerImg = resolveMerchantBannerImage(merchant);
  const logoImg = resolveMerchantLogoImage(merchant);
  const primaryImg = bannerImg || logoImg;

  return {
    ...merchant,
    bannerImageUrl: bannerImg,
    logoImageUrl: logoImg,
    banner: bannerImg,
    bannerImage: bannerImg,
    bannerUrl: bannerImg,
    coverImage: bannerImg,
    image: primaryImg,
    imageUrl: primaryImg,
    logo: logoImg,
  };
}

const exportsObj = {
  CATEGORY_FALLBACK_IMAGES,
  isValidImageUrl,
  getCategoryFallbackImage,
  resolveMerchantBannerImage,
  resolveMerchantLogoImage,
  normalizeMerchantImages,
};

if (typeof exports !== 'undefined') {
  try {
    Object.defineProperty(exports, '__esModule', { value: true });
  } catch (e) {}
  Object.assign(exports, exportsObj);
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = exportsObj;
}
