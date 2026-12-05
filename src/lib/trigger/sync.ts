import { logger, metadata, queue, task } from '@trigger.dev/sdk';
import type { ProductProgress } from '#lib/sync-progress.ts';
import { syncForever } from './sync-forever.ts';
import { syncRetail } from './sync-retail.ts';

export interface SyncAccountInput {
	token: string;
	user_id: string;
}

export interface SyncAccountOutput {
	accounts: { id: number }[];
	character_count: number;
	forever_status?: 'success' | 'failed';
}

function isSyncAccountInput(input: unknown): input is SyncAccountInput {
	if (!input || typeof input !== 'object') return false;
	const candidate = input as Record<string, unknown>;
	return (
		typeof candidate.token === 'string' &&
		candidate.token.length > 0 &&
		typeof candidate.user_id === 'string' &&
		/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
			candidate.user_id
		)
	);
}

const syncQueue = queue({
	name: 'sync',
	concurrencyLimit: 1
});

export const syncAccount = task({
	id: 'sync-account',
	maxDuration: 300,
	queue: syncQueue,
	run: async (payload: SyncAccountInput): Promise<SyncAccountOutput> => {
		if (!isSyncAccountInput(payload)) throw new Error('Invalid sync input.');
		let retailFailed = false;
		const report = (progress: ProductProgress) => {
			metadata.set('progress', { ...progress, retailFailed });
		};
		let retail: SyncAccountOutput | undefined;
		let retailError: unknown;
		try {
			report({ stage: 'discovering', product: 'retail' });
			retail = await syncRetail(payload, report);
		} catch (error) {
			retailError = error;
			retailFailed = true;
		}
		let foreverStatus: 'success' | 'failed' = 'success';
		try {
			report({ stage: 'discovering', product: 'forever' });
			await syncForever(payload.token, payload.user_id, report);
		} catch (error) {
			foreverStatus = 'failed';
			logger.warn('Forever account sync failed', {
				user_id: payload.user_id,
				error: error instanceof Error ? error.message : 'Unknown error'
			});
		}
		if (retailError) throw retailError;
		if (!retail) throw new Error('Retail sync returned no result.');
		return { ...retail, forever_status: foreverStatus };
	},
	catchError: async () => {
		metadata.set('progress', { stage: 'retrying' });
		await metadata.flush();
	}
});
