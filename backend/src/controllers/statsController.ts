import { Response } from 'express';
import { AuthRequest } from '../middlewares/authMiddleware';
import { pool } from '../db';
import { logAction } from '../utils/audit';
import { CAN_SEE, viewer } from '../utils/access';

export const getDashboardStats = async (req: AuthRequest, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const roleName = req.user?.role_name;
    const teamIds = req.user?.teams?.map((t: any) => t.team_id) || [];

    try {
        // 1. Today's Audits
        const auditsRes = await pool.query(`SELECT COUNT(*) FROM audit_logs WHERE timestamp >= current_date`);
        const todayAudits = parseInt(auditsRes.rows[0].count);

        // 2. Active Members
        let membersQuery = 'SELECT COUNT(*) FROM users';
        let membersParams: any[] = [];
        if (roleName !== 'ADMIN') {
            membersQuery = 'SELECT COUNT(DISTINCT user_id) FROM user_teams WHERE team_id = ANY($1::int[])';
            membersParams.push(teamIds);
        }
        const membersRes = await pool.query(membersQuery, membersParams);
        const activeMembers = parseInt(membersRes.rows[0].count);

        // 3. Accessible Documents Count
        let docsQuery = 'SELECT COUNT(*) FROM documents d';
        let docsParams: any[] = [];
        if (roleName !== 'ADMIN') {
            docsQuery += ` WHERE ${CAN_SEE}`;
            docsParams = viewer(req.user);
        }
        const docsRes = await pool.query(docsQuery, docsParams);
        const totalDocs = parseInt(docsRes.rows[0].count);

        // 4. Categories For Bar Graph
        let catQuery = 'SELECT category, COUNT(*) as count FROM documents d';
        let catParams: any[] = [];
        if (roleName !== 'ADMIN') {
            catQuery += ` WHERE ${CAN_SEE}`;
            catParams = viewer(req.user);
        }
        catQuery += ' GROUP BY category';
        const catRes = await pool.query(catQuery, catParams);
        
        const categories = catRes.rows.map(r => ({ name: r.category, value: parseInt(r.count) }));

        // 5. Team Context & Members
        let teams: any[] = [];
        let teamMembers: any[] = [];
        
        if (roleName === 'ADMIN') {
            const teamRes = await pool.query('SELECT id, name, invite_code FROM teams');
            teams = teamRes.rows;
        } else if (teamIds.length > 0) {
            const teamRes = await pool.query('SELECT id, name, invite_code FROM teams WHERE id = ANY($1::int[])', [teamIds]);
            teams = teamRes.rows;
        }

        // Fetch members of all user's teams and include their team_id
        if (roleName === 'ADMIN') {
            const memRes = await pool.query(`
                SELECT u.id, u.full_name, u.email, ut.role_id, ut.team_id, t.name as team_name, u.created_at 
                FROM users u
                JOIN user_teams ut ON u.id = ut.user_id
                JOIN teams t ON ut.team_id = t.id
                ORDER BY u.created_at DESC
            `);
            teamMembers = memRes.rows;
        } else if (teamIds.length > 0) {
            const memRes = await pool.query(`
                SELECT u.id, u.full_name, u.email, ut.role_id, ut.team_id, t.name as team_name, u.created_at 
                FROM users u
                JOIN user_teams ut ON u.id = ut.user_id
                JOIN teams t ON ut.team_id = t.id
                WHERE ut.team_id = ANY($1::int[])
                ORDER BY u.created_at DESC
            `, [teamIds]);
            teamMembers = memRes.rows;
        }

        await logAction(userId, 'DASHBOARD_STATS_VIEW', null, req.ip || 'unknown');

        res.json({
            todayAudits,
            activeMembers,
            totalDocs,
            categories,
            teams,
            teamMembers,
            user: req.user
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Error fetching stats' });
    }
};
