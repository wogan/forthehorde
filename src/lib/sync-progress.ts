export type SyncProgress =
	| { stage: 'retrying' }
	| {
			stage: 'discovering' | 'saving' | 'finishing';
			product: 'retail' | 'forever';
			retailFailed: boolean;
	  }
	| {
			stage: 'fetching' | 'processing';
			product: 'retail' | 'forever';
			completed: number;
			total: number;
			retailFailed: boolean;
	  };

export type ProductProgress = SyncProgress extends infer P
	? P extends { product: 'retail' | 'forever' }
		? Omit<P, 'retailFailed'>
		: never
	: never;

export function readSyncProgress(metadata: unknown): SyncProgress | null {
	if (!metadata || typeof metadata !== 'object' || !('progress' in metadata)) return null;
	const progress = metadata.progress;
	if (!progress || typeof progress !== 'object' || !('stage' in progress)) return null;
	if (progress.stage === 'retrying') return { stage: 'retrying' };
	if (!('product' in progress) || (progress.product !== 'retail' && progress.product !== 'forever'))
		return null;
	if (!('retailFailed' in progress) || typeof progress.retailFailed !== 'boolean') return null;
	const { product, retailFailed } = progress;
	if (
		progress.stage === 'discovering' ||
		progress.stage === 'saving' ||
		progress.stage === 'finishing'
	) {
		return { stage: progress.stage, product, retailFailed };
	}
	if (
		(progress.stage === 'fetching' || progress.stage === 'processing') &&
		'completed' in progress &&
		'total' in progress &&
		typeof progress.completed === 'number' &&
		typeof progress.total === 'number' &&
		Number.isSafeInteger(progress.completed) &&
		Number.isSafeInteger(progress.total) &&
		progress.completed >= 0 &&
		progress.completed <= progress.total
	) {
		return {
			stage: progress.stage,
			product,
			retailFailed,
			completed: progress.completed,
			total: progress.total
		};
	}
	return null;
}

export function progressMessage(progress: SyncProgress): string {
	if (progress.stage === 'retrying') return 'Sync was interrupted. Retrying...';
	const product = progress.product === 'retail' ? 'Retail' : 'WoW: Forever';
	switch (progress.stage) {
		case 'discovering':
			return `Finding your ${product} characters...`;
		case 'fetching':
			return `Fetching ${product} characters: ${progress.completed} of ${progress.total}.`;
		case 'processing':
			return `Processing ${product} characters: ${progress.completed} of ${progress.total}.`;
		case 'saving':
			return `Saving your ${product} characters...`;
		case 'finishing':
			return `Finishing your ${product} sync...`;
	}
}
