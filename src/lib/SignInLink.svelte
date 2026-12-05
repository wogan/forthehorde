<script lang="ts">
	import { resolve } from '$app/paths';

	let { variant = 'primary' }: { variant?: 'primary' | 'header' } = $props();
	let connecting = $state(false);

	function startConnecting(event: MouseEvent) {
		if (
			event.button === 0 &&
			!event.metaKey &&
			!event.ctrlKey &&
			!event.shiftKey &&
			!event.altKey
		) {
			connecting = true;
		}
	}
</script>

<a
	class="sign-in"
	class:header={variant === 'header'}
	href={resolve('/auth')}
	data-sveltekit-preload-data={false}
	data-sveltekit-reload
	onclick={startConnecting}
>
	{variant === 'header' ? 'Sign in' : 'Continue with Battle.net'}
	<span aria-hidden="true"> &#8599;</span>
</a>
{#if connecting}
	<span class="status" role="status">Connecting to Battle.net...</span>
{/if}

<style>
	a.sign-in.sign-in {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 1px solid #c4975a;
		border-radius: 6px;
		padding: 0.85rem 1.15rem;
		background: #c4975a;
		color: #17120d;
		font-size: 0.9rem;
		font-weight: 700;
		text-decoration: none;
	}

	a.sign-in.sign-in:hover {
		background: #e2bd87;
	}

	a.sign-in.header {
		border-color: #46403a;
		padding: 0.55rem 0.8rem;
		background: transparent;
		color: #d4cdc1;
		font-size: 0.8rem;
		white-space: nowrap;
	}

	a.sign-in.header:hover {
		border-color: #a1835b;
		color: #fff;
	}

	.status {
		display: block;
		margin-top: 0.6rem;
		color: #cfc4b4;
		font-size: 0.8rem;
	}
</style>
