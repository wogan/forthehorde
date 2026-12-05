import { describe, expect, it } from 'vitest';
import { progressMessage, readSyncProgress } from './sync-progress';

describe('sync progress', () => {
	it('shows empty rosters and the distinct saving and retry stages', () => {
		expect(
			progressMessage({
				stage: 'fetching',
				product: 'retail',
				completed: 0,
				total: 0,
				retailFailed: false
			})
		).toBe('Fetching Retail characters: 0 of 0.');
		expect(progressMessage({ stage: 'saving', product: 'retail', retailFailed: false })).toBe(
			'Saving your Retail characters...'
		);
		expect(progressMessage({ stage: 'discovering', product: 'forever', retailFailed: false })).toBe(
			'Finding your Forever characters...'
		);
		expect(progressMessage({ stage: 'retrying' })).toContain('Retrying');
	});

	it('rejects invalid counts and preserves a Retail failure during Forever processing', () => {
		expect(
			readSyncProgress({
				progress: {
					stage: 'processing',
					product: 'forever',
					completed: 1,
					total: 2,
					retailFailed: true,
					secret: 'not exposed'
				}
			})
		).toEqual({
			stage: 'processing',
			product: 'forever',
			completed: 1,
			total: 2,
			retailFailed: true
		});
		expect(
			readSyncProgress({
				progress: {
					stage: 'fetching',
					product: 'retail',
					completed: 4,
					total: 3,
					retailFailed: false
				}
			})
		).toBeNull();
	});
});
