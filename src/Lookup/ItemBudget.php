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
use FoF\ScavengerHunt\HidingSpot\HidingSpotRegistry;
use FoF\ScavengerHunt\HidingSpot\ReportedPage;
use Illuminate\Contracts\Cache\LockProvider;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Contracts\Cache\Repository;

/**
 * Some spots take any item the actor can see, wherever it is reported: a discussion can turn up
 * in some discussion list on any page, so nothing ties it to the page. Only the number of
 * different items reported in a day holds back a script sweeping every discussion or user for
 * Parts, so each actor gets a daily budget of them per kind of item. Items already counted
 * today are free; spots tied to their page (a constraint) are not counted.
 */
class ItemBudget
{
    /**
     * Different items of one kind a day: far more than a member browses, far fewer than a forum has.
     */
    public const DAILY_ITEMS = 1000;

    /**
     * Seconds a lookup waits for another of the same actor's to finish counting.
     */
    public const LOCK_WAIT = 3;

    public function __construct(
        protected Repository $cache,
        protected HidingSpotRegistry $spots,
    ) {
    }

    /**
     * @param string $who the actor's identity for the daily count, e.g. `user:12` or `ip:…`
     */
    public function apply(ReportedPage $page, string $who): ReportedPage
    {
        $wanted = [];

        foreach ($page->spots as $reported) {
            if ($reported->contextType !== null && $reported->contextId !== null && $this->spots->get($reported->spot)?->constrain === null) {
                $wanted[$reported->contextType][$reported->contextId] = true;
            }
        }

        if ($wanted === []) {
            return $page;
        }

        $allowed = [];
        $day = Carbon::now()->format('Ymd');

        foreach ($wanted as $type => $ids) {
            $key = 'fof-scavenger-hunt.items.'.sha1("$who|$type").".$day";

            // Read, count and write as one step: lookups running at the same time would otherwise
            // each start from the same list and overwrite the items the others counted.
            $admitted = $this->locked("$key.lock", function () use ($key, $ids) {
                $seen = $this->cache->get($key);
                $seen = is_array($seen) ? $seen : [];
                $before = count($seen);
                $admitted = [];

                foreach (array_keys($ids) as $id) {
                    if (isset($seen[$id]) || count($seen) < self::DAILY_ITEMS) {
                        $seen[$id] = true;
                        $admitted[$id] = true;
                    }
                }

                if (count($seen) !== $before) {
                    $this->cache->put($key, $seen, 90000);
                }

                return $admitted;
            });

            $allowed[$type] = $admitted;
        }

        return $page->withSpots(array_values(array_filter(
            $page->spots,
            fn ($reported) => $reported->contextType === null
                || $this->spots->get($reported->spot)?->constrain !== null
                || isset($allowed[$reported->contextType][$reported->contextId])
        )));
    }

    /**
     * @param callable(): array<int, true> $callback
     * @return array<int, true> the items admitted; none when the lock can't be had in time
     */
    protected function locked(string $name, callable $callback): array
    {
        $store = $this->cache->getStore();

        if (! $store instanceof LockProvider) {
            return $callback();
        }

        try {
            return $store->lock($name, 10)->block(self::LOCK_WAIT, $callback);
        } catch (LockTimeoutException) {
            // Failing closed: a flood of parallel lookups is exactly what the budget is for.
            return [];
        }
    }
}
