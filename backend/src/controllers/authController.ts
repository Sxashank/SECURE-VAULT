import { Response } from 'express';
import { pool } from '../db';
import { logAction } from '../utils/audit';
import { AuthRequest } from '../middlewares/authMiddleware';

export const joinTeam = async (req: AuthRequest, res: Response): Promise<void> => {
    const { teamCode } = req.body;
    const userId = req.user?.id;

    try {
        const teamRes = await pool.query('SELECT id, name FROM teams WHERE invite_code = $1', [teamCode]);
        if (teamRes.rows.length === 0) { 
            res.status(404).json({ message: 'Invalid team code' }); 
            return; 
        }
        
        // Give them a 'USER' role in this team by default
        const roleRes = await pool.query("SELECT id FROM roles WHERE name = 'USER'");
        const roleId = roleRes.rows[0].id;
        
        await pool.query(
            'INSERT INTO user_teams (user_id, team_id, role_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', 
            [userId, teamRes.rows[0].id, roleId]
        );
        await logAction(userId, 'JOINED_TEAM', `team_${teamRes.rows[0].id}`, req.ip || 'unknown');
        
        res.json({ message: 'Joined team successfully', teamName: teamRes.rows[0].name });
    } catch(err) { 
        console.error(err);
        res.status(500).json({message: 'Server error'}); 
    }
};
export const createTeam = async (req: AuthRequest, res: Response): Promise<void> => {
    const { teamName, teamCode } = req.body;
    const userId = req.user?.id;

    console.log('CREATE TEAM ATTEMPT:', { teamName, teamCode, userId });
    if (!teamName || !teamCode) {
        res.status(400).json({ message: 'Team Name and Code are required' });
        return;
    }

    try {
        const newTeam = await pool.query(
            'INSERT INTO teams (name, invite_code) VALUES ($1, $2) RETURNING id',
            [teamName, teamCode]
        );
        const teamId = newTeam.rows[0].id;

        // Automatically join the creator to the team as a MANAGER
        const roleRes = await pool.query("SELECT id FROM roles WHERE name = 'MANAGER'");
        const roleId = roleRes.rows[0].id;

        await pool.query(
            'INSERT INTO user_teams (user_id, team_id, role_id) VALUES ($1, $2, $3)',
            [userId, teamId, roleId]
        );

        await logAction(userId, 'CREATED_TEAM', `team_${teamId}`, req.ip || 'unknown');
        res.status(201).json({ message: 'Team created successfully', teamId, teamName });
    } catch (err: any) {
        if (err.code === '23505') {
            res.status(409).json({ message: 'Team Code already in use' });
            return;
        }
        console.error(err);
        res.status(500).json({ message: 'Server error' });
    }
};
