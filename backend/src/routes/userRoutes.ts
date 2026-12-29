import { Router } from 'express';
import { searchUsers, leaveTeam, kickMember, getAllUsers, updateUserRole, getTeamMembers, createTeam } from '../controllers/userController';
import { authenticate } from '../middlewares/authMiddleware';

const router = Router();

router.get('/search', authenticate, searchUsers);
router.post('/leave-team', authenticate, leaveTeam);
router.post('/kick-member', authenticate, kickMember);
router.get('/', authenticate, getAllUsers);
router.patch('/role', authenticate, updateUserRole);
router.get('/team/:teamId/members', authenticate, getTeamMembers);
router.post('/team', authenticate, createTeam);

export default router;
