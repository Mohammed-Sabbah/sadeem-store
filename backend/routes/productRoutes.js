const express = require('express');
const { ROLE } = require('../constants/enums');

// Middlewares 
const { authenticate, authorize, verifyActiveStore } = require('../middleware/auth');
const sellerOnly = [authenticate, authorize(ROLE.SELLER), verifyActiveStore];
const adminOnly = [authenticate, authorize(ROLE.ADMIN)];
const upload = require("../middleware/upload")
const uploadToCloudinary = require("../middleware/uploadToCloudinary")

// Controllers
const {
    getPublicProducts,
    getPublicProduct,
    getSellerProducts,
    getAdminProducts,
    getAdminProductById,
    createProduct,
    updateProduct,
    deleteProduct,
    updateProductApproval,
    updateProductFeatured,
    getPublicHeroSlider,
    getAdminHeroSlider,
    updateAdminHeroSlider,
    deactivateAdminRestaurantProduct,
} = require('../controllers/productController');

// Validators
const {
    validateProductId,
    validatePublicProductQuery,
    validateSellerProductQuery,
    validateAdminProductQuery,
    validateCreateProduct,
    validateUpdateProduct,
    validateProductApproval,
    validateProductFeatured,
    validateHeroSliderUpdate,
} = require('../schemas/productSchema');

const router = express.Router();
const imageFolder = "products"

// Product routes

// Get All Products - Active and Approved
router.get('/', validatePublicProductQuery, getPublicProducts);

// Public Hero Slider (curated products)
router.get('/hero-slider', getPublicHeroSlider);

// Get Seller Products 
router.get('/seller', ...sellerOnly, validateSellerProductQuery, getSellerProducts);

// Admin Hero Slider Management (must precede /admin/:id)
router.get('/admin/hero-slider', ...adminOnly, getAdminHeroSlider);
router.put('/admin/hero-slider', ...adminOnly, validateHeroSliderUpdate, updateAdminHeroSlider);

// Get All Products For Admin
router.get('/admin', ...adminOnly, validateAdminProductQuery, getAdminProducts);
router.get('/admin/:id', ...adminOnly, validateProductId, getAdminProductById);
router.patch(
    '/admin/:id/availability',
    ...adminOnly,
    validateProductId,
    deactivateAdminRestaurantProduct
);



const { resolveAdminStore, archiveProduct } = require('../services/productManagement');
router.get('/admin/stores/:storeId', ...adminOnly, resolveAdminStore, (req, res) =>
    require('../utils/responses').success(res, 200, { store: req.store }));
router.post('/admin/stores/:storeId', ...adminOnly, resolveAdminStore,
    upload.array('images', 5), validateCreateProduct, uploadToCloudinary(imageFolder), createProduct);
router.patch('/admin/:id', ...adminOnly, validateProductId, resolveAdminStore,
    upload.array('images', 5), validateUpdateProduct, uploadToCloudinary(imageFolder), updateProduct);
router.patch('/admin/:id/archive', ...adminOnly, validateProductId, resolveAdminStore, archiveProduct);

// Create Product
router.post('/',
    ...sellerOnly,
    upload.array("images", 5),
    validateCreateProduct,
    uploadToCloudinary(imageFolder),
    createProduct);

// Get Public Product - Active and Approved
router.get('/:id', validateProductId, getPublicProduct);

// Update Product - Seller
router.patch('/:id',
    ...sellerOnly,
    validateProductId,
    upload.array("images", 5),
    validateUpdateProduct,
    uploadToCloudinary(imageFolder),
    updateProduct
);

// Change Product Approve Status - Admin
router.patch(
    '/:id/approval',
    ...adminOnly,
    validateProductId,
    validateProductApproval,
    updateProductApproval
);

// Toggle Product Featured Flag - Admin
router.patch(
    '/:id/featured',
    ...adminOnly,
    validateProductId,
    validateProductFeatured,
    updateProductFeatured
);

// Delete Product - Seller
router.delete('/:id', ...sellerOnly, validateProductId, deleteProduct);

module.exports = router;
