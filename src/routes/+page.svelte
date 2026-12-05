<script lang="ts">
	import { resolve } from '$app/paths';
	import SignInLink from '#lib/SignInLink.svelte';

	let { data } = $props();
</script>

<svelte:head>
	<title>Warbands | Your characters, together</title>
	<meta
		name="description"
		content="Keep track of your World of Warcraft characters in one place."
	/>
</svelte:head>

<div class="home">
	{#if data.username}
		<section class="hero">
			<div>
				<p class="eyebrow">Your collection</p>
				<h1>Welcome back, {data.username}<span>.</span></h1>
				<p class="intro">Your characters and adventures are waiting for you.</p>
				<a class="primary" href={resolve('/warband')} data-sveltekit-preload-data={false}>
					View your warband <span aria-hidden="true">&#8594;</span>
				</a>
			</div>
			<aside class="card">
				<p class="card-label">Your last sync</p>
				<h2>{data.product === 'forever' ? 'WoW: Forever' : 'Retail'}</h2>
				{#if data.lastSuccessfulSyncAt}
					<p>
						Last successfully synced
						<time datetime={data.lastSuccessfulSyncAt}>
							{data.lastSuccessfulSyncAt.slice(0, 10)}
							{data.lastSuccessfulSyncAt.slice(11, 16)} UTC
						</time>
					</p>
				{:else}
					<p>No successful sync yet.</p>
				{/if}
				<a href={resolve('/sync')}>Sync your characters &#8594;</a>
			</aside>
		</section>
	{:else}
		<section class="hero">
			<div>
				<p class="eyebrow">Your adventures, together</p>
				<h1>Every character has a story<span>.</span></h1>
				<p class="intro">
					Bring your World of Warcraft characters together and keep track of your warband in one
					place.
				</p>
				<SignInLink />
				<p class="note">Retail and WoW: Forever &middot; US region</p>
			</div>
			<aside class="card preview" aria-label="Warband preview">
				<p class="card-label">Your collection</p>
				<h2>Your warband<span>.</span></h2>
				<p>A glimpse of your roster. Character details shown are examples.</p>
				<div class="preview-row">
					<span class="preview-icon">01</span><span>
						Character name<br /><small>Warrior &middot; Level 90</small>
					</span>
				</div>
				<div class="preview-row">
					<span class="preview-icon">02</span><span>
						Character name<br /><small>Mage &middot; Level 80</small>
					</span>
				</div>
				<div class="preview-row">
					<span class="preview-icon">03</span><span>
						Character name<br /><small>Druid &middot; Level 70</small>
					</span>
				</div>
			</aside>
		</section>
		<section class="how">
			<p class="eyebrow">Getting started</p>
			<h2>A few steps to your warband.</h2>
			<div class="steps">
				<div>
					<span>01</span>
					<h3>Connect</h3>
					<p>Continue to Battle.net and sign in to your account.</p>
				</div>
				<div>
					<span>02</span>
					<h3>Authorize</h3>
					<p>Allow access to your WoW profile so we can find your characters.</p>
				</div>
				<div>
					<span>03</span>
					<h3>Explore</h3>
					<p>Open your warband and sync your characters when you're ready.</p>
				</div>
			</div>
		</section>
	{/if}
</div>

<style>
	.home {
		padding: 5rem 0 6rem;
	}
	.hero {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(280px, 0.8fr);
		gap: 5rem;
		align-items: center;
	}
	.eyebrow,
	.card-label {
		color: #c4975a;
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.13em;
		text-transform: uppercase;
	}
	h1,
	h2,
	h3 {
		font-family: Georgia, serif;
	}
	h1 {
		max-width: 700px;
		margin: 0.8rem 0 1.3rem;
		font-size: clamp(2.8rem, 6vw, 5rem);
		line-height: 1.06;
		letter-spacing: -0.035em;
	}
	h1 span,
	.preview h2 span {
		color: #c4975a;
	}
	.intro {
		max-width: 570px;
		margin: 0 0 2rem;
		color: #bdb6aa;
		font-size: 1.1rem;
		line-height: 1.7;
	}
	.note {
		margin-top: 1rem;
		color: #9c958b;
		font-size: 0.85rem;
	}
	.card {
		border: 1px solid #3b342d;
		border-radius: 12px;
		padding: 2rem;
		background: #1b1b1c;
		box-shadow: 0 20px 60px #0003;
	}
	.card h2 {
		margin: 0.5rem 0;
		font-size: 1.8rem;
	}
	.card p:not(.card-label) {
		color: #aaa59c;
		line-height: 1.6;
	}
	.card time {
		display: block;
		color: #ece9e1;
	}
	.card a {
		display: inline-block;
		margin-top: 1rem;
		font-weight: 600;
	}
	.preview-row {
		display: flex;
		align-items: center;
		gap: 1rem;
		border-top: 1px solid #37322d;
		padding: 1rem 0;
		color: #ede8df;
		font-weight: 600;
	}
	.preview-row small {
		color: #aaa59c;
		font-weight: 400;
	}
	.preview-icon {
		display: grid;
		width: 42px;
		height: 42px;
		flex: none;
		place-items: center;
		border: 1px solid #594735;
		border-radius: 8px;
		color: #c4975a;
		font-size: 0.75rem;
	}
	a.primary.primary {
		display: inline-flex;
		gap: 0.75rem;
		border-radius: 6px;
		padding: 0.85rem 1.15rem;
		background: #c4975a;
		font-size: 0.9rem;
		font-weight: 700;
		text-decoration: none;
	}
	.primary {
		color: #17120d;
	}
	a.primary.primary:hover {
		background: #e2bd87;
	}
	.how {
		margin-top: 6rem;
		border-top: 1px solid #302c27;
		padding-top: 3rem;
	}
	.how h2 {
		margin: 0.5rem 0 2rem;
		font-size: 2rem;
	}
	.steps {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 2rem;
	}
	.steps span {
		color: #c4975a;
		font-size: 0.8rem;
		font-weight: 700;
	}
	.steps h3 {
		margin: 0.8rem 0 0.4rem;
		font-size: 1.2rem;
	}
	.steps p {
		max-width: 310px;
		color: #aaa59c;
		line-height: 1.6;
	}
	@media (max-width: 700px) {
		.home {
			padding: 3rem 0 4rem;
		}
		.hero,
		.steps {
			grid-template-columns: 1fr;
			gap: 2rem;
		}
		.how {
			margin-top: 4rem;
		}
	}
</style>
