<script lang="ts">
	import { resolve } from '$app/paths';
	import SignInLink from '#lib/SignInLink.svelte';
	let { data } = $props();
</script>

<svelte:head><title>Sign in | Warbands</title></svelte:head>

<section class="auth-error" aria-labelledby="heading">
	<p class="eyebrow">Battle.net sign-in</p>
	<h1 id="heading">Let's try that again<span>.</span></h1>
	<p>{data.error} Your characters and saved data are still available after you sign in.</p>
	<div class="actions">
		<SignInLink />
		<a href={resolve('/')}>Back to home</a>
	</div>
</section>

<style>
	.auth-error {
		max-width: 600px;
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
		color: #bdb6aa;
		line-height: 1.7;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 1.5rem;
		margin-top: 2rem;
	}
	@media (max-width: 600px) {
		.auth-error {
			margin: 3rem auto;
			padding: 1.5rem;
		}
	}
</style>
