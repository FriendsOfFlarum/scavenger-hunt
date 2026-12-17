<?php

/*
 * This file is part of fof/scavenger-hunt.
 *
 * Copyright (c) FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

namespace FoF\ScavengerHunt\Lookup;

use Carbon\Carbon;
use Flarum\Http\RequestUtil;
use Flarum\Settings\SettingsRepositoryInterface;
use Flarum\User\User;
use FoF\ScavengerHunt\Event\LookupLimitReached;
use FoF\ScavengerHunt\Setting;
use Illuminate\Contracts\Cache\Repository;
use Illuminate\Contracts\Events\Dispatcher;
use Psr\Http\Message\ServerRequestInterface;

/**
 * Holds a lookup script to roughly human browsing speed: a per-minute and a daily limit, per
 * member or per guest address. Claims get the same per-minute limit, so junk tokens cannot be flooded. Counters live in the cache, so the limit costs no database queries.
 */
class LookupThrottler
{
    public const ROUTE = 'scavenger-hunt-encounters.lookup';
    public const CLAIM_ROUTE = 'scavenger-hunt-finds.claim';

    public function __construct(
        protected Repository $cache,
        protected SettingsRepositoryInterface $settings,
        protected Dispatcher $events,
    ) {
    }

    public function __invoke(ServerRequestInterface $request): ?bool
    {
        $route = $request->getAttribute('routeName');

        if ($route !== self::ROUTE && $route !== self::CLAIM_ROUTE) {
            return null;
        }

        $actor = RequestUtil::getActor($request);
        $now = Carbon::now();
        $who = self::identity($request, $actor);

        $perMinute = $this->hit("fof-scavenger-hunt.throttle.$route.".sha1($who).'.'.$now->format('YmdHi'), 120);

        if ($perMinute > max(1, (int) $this->settings->get(Setting::LOOKUP_RATE_LIMIT))) {
            return true;
        }

        if ($route === self::CLAIM_ROUTE) {
            return null;
        }

        // Guests count per address, like the per-minute limit, so a script can't map the hunts
        // guests can see without one.
        $limit = max(1, (int) $this->settings->get(Setting::DAILY_LOOKUP_LIMIT));
        $today = $this->hit('fof-scavenger-hunt.daily.'.($actor->isGuest() ? sha1($who) : $actor->id).'.'.$now->format('Ymd'), 90000);

        if ($today === $limit + 1 && ! $actor->isGuest()) {
            $this->events->dispatch(new LookupLimitReached($actor));
        }

        return $today > $limit ? true : null;
    }

    /**
     * Who a lookup counts against: a member by account, a guest by address. An IPv6 guest counts
     * by their /64, since one connection usually has a whole /64 to pick addresses from.
     */
    public static function identity(ServerRequestInterface $request, User $actor): string
    {
        if (! $actor->isGuest()) {
            return 'user:'.$actor->id;
        }

        $ip = (string) ($request->getAttribute('ipAddress') ?? $request->getServerParams()['REMOTE_ADDR'] ?? '');

        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false) {
            $packed = inet_pton($ip);

            // An IPv4-mapped address (::ffff:a.b.c.d) is one IPv4 address.
            if ($packed !== false && ! str_starts_with($packed, str_repeat("\0", 10)."\xff\xff")) {
                return 'ip6:'.bin2hex(substr($packed, 0, 8));
            }
        }

        return 'ip:'.$ip;
    }

    protected function hit(string $key, int $ttl): int
    {
        $this->cache->add($key, 0, $ttl);

        return (int) $this->cache->increment($key);
    }
}
