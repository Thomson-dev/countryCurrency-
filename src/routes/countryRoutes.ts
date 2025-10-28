import express from 'express';
import {
  refreshCountries,
  getCountries,
  getCountry,
  deleteCountry,
  getStatus,
  getSummaryImage
} from '../controllers/countryController';

const router = express.Router();


router.post('/refresh', refreshCountries);
router.get('/', getCountries);
// Specific static routes must come before parameter routes like '/:name'
router.get('/status', getStatus);
router.get('/image', getSummaryImage);
router.get('/:name', getCountry);
router.delete('/:name', deleteCountry);

export default router;
