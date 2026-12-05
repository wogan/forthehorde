<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { progressMessage, type SyncProgress } from '#lib/sync-progress.ts';

	let message = $state('Checking for a sync in progress...');
	let checking = $state(true);
	let started = $state(false);
	let failed = $state(false);
	let signInRequired = $state(false);
	let retailFailed = $state(false);
	let controller: AbortController;

	async function monitor(signal: AbortSignal) {
		while (!signal.aborted) {
			const response = await fetch(resolve('/sync/run'), { signal, cache: 'no-store' });
			const result = await response.json();
			if (!response.ok || result.status === 'failed') {
				signInRequired = response.status === 401;
				throw new Error(result.error || 'Could not check the sync status.');
			}
			checking = false;
			if (result.status === 'idle') {
				started = false;
				message = 'Sync your account to update your characters.';
				return;
			}
			if (result.status === 'completed') {
				if (result.foreverStatus === 'failed') {
					failed = true;
					message =
						'Retail synced, but Forever could not be updated. Your saved data is still available.';
					return;
				}
				await goto(resolve('/warband'));
				return;
			}
			if (result.status !== 'running') throw new Error('Unexpected sync status. Please retry.');
			started = true;
			if (result.progress) {
				const progress: SyncProgress = result.progress;
				message = progressMessage(progress);
				retailFailed = 'retailFailed' in progress && progress.retailFailed;
			} else if (result.queued) {
				message = 'Waiting for a sync worker...';
			} else {
				message = 'Starting your character sync...';
			}
			await new Promise((resolve) => setTimeout(resolve, 2000));
		}
	}

	async function sync(start: boolean) {
		controller?.abort();
		controller = new AbortController();
		const signal = controller.signal;
		failed = false;
		checking = true;
		started = false;
		signInRequired = false;
		retailFailed = false;
		message = start ? 'Starting your character sync...' : 'Checking for a sync in progress...';
		try {
			if (start) {
				const response = await fetch(resolve('/sync/run'), { method: 'POST', signal });
				if (!response.ok) {
					const result = await response.json();
					signInRequired = response.status === 401;
					throw new Error(result.error || 'Could not start the sync.');
				}
				started = true;
			}
			await monitor(signal);
		} catch (error) {
			if (signal.aborted) return;
			checking = false;
			failed = true;
			message = error instanceof Error ? error.message : 'Sync failed. Please retry.';
		}
	}

	onMount(() => {
		void sync(false);
		return () => controller?.abort();
	});
</script>

<svelte:head><title>Syncing | Warbands</title></svelte:head>

<section class="sync" aria-labelledby="sync-heading">
	<p class="eyebrow">Your collection</p>
	<h1 id="sync-heading">
		{failed
			? 'Your sync needs attention'
			: started || checking
				? 'Gathering your warband'
				: 'Sync your warband'}<span>.</span>
	</h1>
	<p role="status">{message}</p>
	{#if !failed}
		{#if started}
			<p class="detail">
				Your sync continues in the background. Return to this page to check its progress.
			</p>
		{/if}
		{#if retailFailed}
			<p class="detail">Retail could not be updated. We'll still try to update WoW: Forever.</p>
		{/if}
		{#if !checking && !started}
			<div class="actions">
				<button type="button" onclick={() => sync(true)}>Start sync</button>
				<a href={resolve('/warband')} data-sveltekit-preload-data={false}>View saved warband</a>
			</div>
		{/if}
	{:else}
		<div class="actions">
			{#if signInRequired}
				<a href={resolve('/auth')} data-sveltekit-preload-data={false} data-sveltekit-reload>
					Sign in again
				</a>
			{:else}
				<button type="button" onclick={() => sync(true)}>Retry sync</button>
			{/if}
			<a href={resolve('/warband')} data-sveltekit-preload-data={false}>View saved warband</a>
		</div>
	{/if}
</section>

<style>
	.sync {
		max-width: 650px;
		margin: 5rem auto;
		border: 1px solid #3b342d;
		border-radius: 12px;
		padding: 2.5rem;
		background: #1b1b1c;
	}
	.eyebrow {
		color: #c4975a;
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.13em;
		text-transform: uppercase;
	}
	h1 {
		margin: 0.8rem 0 1rem;
		font-family: Georgia, serif;
		font-size: clamp(2.2rem, 5vw, 3.2rem);
	}
	h1 span {
		color: #c4975a;
	}
	p:not(.eyebrow) {
		color: #d7d0c4;
		line-height: 1.7;
	}
	p.detail {
		color: #aaa59c;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1.5rem;
		margin-top: 2rem;
	}
	button {
		border: 0;
		border-radius: 6px;
		padding: 0.85rem 1.15rem;
		background: #c4975a;
		color: #17120d;
		font-weight: 700;
		cursor: pointer;
	}
	button:hover {
		background: #e2bd87;
	}
	@media (max-width: 600px) {
		.sync {
			margin: 3rem auto;
			padding: 1.5rem;
		}
	}
</style>
