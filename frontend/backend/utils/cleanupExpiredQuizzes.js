'use strict';

const supabase = require('../config/supabase');
const logger = require('./logger');

/**
 * Utility: Automatically purges quiz data older than 10 days
 */
async function cleanupExpiredQuizzes() {
  try {
    const tenDaysAgoIso = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();

    logger.info('Running 10-day quiz retention cleanup worker...');

    // Delete quizzes created before 10 days ago or expired
    const { data: deletedQuizzes, error } = await supabase
      .from('quizzes')
      .delete()
      .or(`created_at.lt.${tenDaysAgoIso},expires_at.lt.${new Date().toISOString()}`)
      .select('id, title, created_at');

    if (error) {
      // Fallback: If expires_at column does not exist yet on Supabase schema cache
      if (error.message?.includes('expires_at') || error.message?.includes('schema cache')) {
        const { data: fallbackDeleted, error: fallbackErr } = await supabase
          .from('quizzes')
          .delete()
          .lt('created_at', tenDaysAgoIso)
          .select('id, title, created_at');

        if (fallbackErr) {
          logger.error('Expired quiz cleanup error (fallback):', fallbackErr);
          return { success: false, deletedCount: 0, error: fallbackErr.message };
        }

        const count = fallbackDeleted ? fallbackDeleted.length : 0;
        if (count > 0) {
          logger.info(`Automated retention cleanup: Purged ${count} expired quizzes older than 10 days.`);
        }
        return { success: true, deletedCount: count };
      }

      logger.error('Expired quiz cleanup error:', error);
      return { success: false, deletedCount: 0, error: error.message };
    }

    const count = deletedQuizzes ? deletedQuizzes.length : 0;
    if (count > 0) {
      logger.info(`Automated retention cleanup: Purged ${count} expired quizzes older than 10 days.`);
    }
    return { success: true, deletedCount: count };
  } catch (err) {
    logger.error('Unexpected error in cleanupExpiredQuizzes worker:', err);
    return { success: false, deletedCount: 0, error: err.message };
  }
}

module.exports = cleanupExpiredQuizzes;
