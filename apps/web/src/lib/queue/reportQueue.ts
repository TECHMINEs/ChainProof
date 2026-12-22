import { Queue, type ConnectionOptions } from 'bullmq';

export type ReportType = 'CERTIFICATE' | 'FULL_CHAIN' | 'CASE_BUNDLE' | 'CHAIN_REPORT';

export interface ReportJob {
  evidenceId?: string;
  caseId: string;
  reportType: ReportType;
  generatedById: string;
}

/** Named apart from the old Bull queue ("report-generation"), whose Redis data BullMQ cannot read. */
export const REPORT_QUEUE = 'reports';

export const queueConnection: ConnectionOptions = {
  url: process.env.REDIS_URL || 'redis://localhost:6379',
  // Required by BullMQ workers, which block on Redis while waiting for jobs
  maxRetriesPerRequest: null,
};

export const reportQueue = new Queue<ReportJob>(REPORT_QUEUE, { connection: queueConnection });

export async function addReportJob(
  evidenceId: string | undefined,
  caseId: string,
  reportType: ReportType,
  generatedById: string
) {
  return await reportQueue.add(reportType, { evidenceId, caseId, reportType, generatedById }, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: 100,
  });
}
