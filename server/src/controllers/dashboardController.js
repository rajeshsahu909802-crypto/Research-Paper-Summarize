import mongoose from 'mongoose';
import { Paper } from '../models/Paper.js';
import { Summary } from '../models/Summary.js';
import { PAPER_STATUSES, ACTIVE_PROCESSING_STATUSES } from '../utils/errors.js';

export async function getDashboardStats(req, res, next) {
  try {
    const userObjId = new mongoose.Types.ObjectId(req.userId);

    const [statusCounts, totalSummaries, verifiedEvidenceAgg, weeklyTrend] = await Promise.all([
      Paper.aggregate([
        { $match: { userId: userObjId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Summary.countDocuments({ userId: userObjId }),
      Summary.aggregate([
        { $match: { userId: userObjId } },
        { $unwind: { path: '$evidence', preserveNullAndEmptyArrays: true } },
        {
          $group: {
            _id: null,
            totalEvidence: {
              $sum: { $cond: [{ $ifNull: ['$evidence.claim', false] }, 1, 0] },
            },
            verifiedEvidence: {
              $sum: {
                $cond: [{ $eq: ['$evidence.verificationStatus', 'verified'] }, 1, 0],
              },
            },
          },
        },
      ]),
      Paper.aggregate([
        {
          $match: {
            userId: userObjId,
            createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            uploads: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $eq: ['$status', PAPER_STATUSES.COMPLETED] }, 1, 0] },
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const countsMap = {};
    let totalUploaded = 0;
    for (const row of statusCounts) {
      countsMap[row._id] = row.count;
      totalUploaded += row.count;
    }

    const completedCount = countsMap[PAPER_STATUSES.COMPLETED] || 0;
    const needsReviewCount = countsMap[PAPER_STATUSES.NEEDS_HUMAN_REVIEW] || 0;
    const failedCount = countsMap[PAPER_STATUSES.FAILED] || 0;
    const inProgressCount = ACTIVE_PROCESSING_STATUSES.reduce(
      (sum, st) => sum + (countsMap[st] || 0),
      countsMap[PAPER_STATUSES.UPLOADED] || 0
    );

    const evStats = verifiedEvidenceAgg[0] || { totalEvidence: 0, verifiedEvidence: 0 };

    res.json({
      success: true,
      data: {
        totalUploaded,
        successfullySummarized: completedCount,
        needsManualReview: needsReviewCount,
        failed: failedCount,
        inProgress: inProgressCount,
        totalSummaries,
        evidenceVerificationRate:
          evStats.totalEvidence > 0
            ? Math.round((evStats.verifiedEvidence / evStats.totalEvidence) * 100)
            : 0,
        statusBreakdown: [
          { name: 'Completed', value: completedCount },
          { name: 'Needs Review', value: needsReviewCount },
          { name: 'In Progress', value: inProgressCount },
          { name: 'Failed', value: failedCount },
        ],
        uploadTrend: weeklyTrend.map((d) => ({
          date: d._id,
          uploads: d.uploads,
          completed: d.completed,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getRecentDashboardActivity(req, res, next) {
  try {
    const recentPapers = await Paper.find({ userId: req.userId })
      .sort({ updatedAt: -1 })
      .limit(8)
      .select('title authors status statusMessage sourceType sourceUrl pageCount createdAt updatedAt statusHistory')
      .lean();

    const recentActivity = [];
    for (const p of recentPapers) {
      const latestEvent = p.statusHistory?.[p.statusHistory.length - 1];
      recentActivity.push({
        paperId: p._id,
        title: p.title,
        status: p.status,
        message: latestEvent?.message || p.statusMessage,
        timestamp: latestEvent?.timestamp || p.updatedAt,
      });
    }

    res.json({
      success: true,
      data: {
        recentPapers,
        recentActivity: recentActivity.slice(0, 8),
      },
    });
  } catch (err) {
    next(err);
  }
}
