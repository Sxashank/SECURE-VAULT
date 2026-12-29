import { pool } from '../db';

/**
 * Who may see document `d`, as SQL: the uploader, the team or department it was shared with, or people named on it.
 * Use it with the parameters from `viewer`. Admins see everything and skip it.
 */
export const CAN_SEE = `(
    d.uploaded_by = $1
    OR (d.is_public_to_team AND d.team_id = ANY($2::int[]))
    OR (d.is_public_to_department AND d.department_id = $3)
    OR EXISTS (SELECT 1 FROM document_permissions dp WHERE dp.document_id = d.id AND dp.user_id = $1)
)`;

export const viewer = (user: any) => [user.id, (user.teams || []).map((t: any) => t.team_id), user.department_id];

/** The document, or null when it doesn't exist or this person may not see it. Both look the same from outside. */
export const findVisible = async (user: any, documentId: unknown) => {
    const id = Number(documentId);
    if (!Number.isInteger(id)) return null;
    const res = user.role_name === 'ADMIN'
        ? await pool.query('SELECT * FROM documents d WHERE d.id = $1', [id])
        : await pool.query(`SELECT * FROM documents d WHERE ${CAN_SEE} AND d.id = $4`, [...viewer(user), id]);
    return res.rows[0] || null;
};
