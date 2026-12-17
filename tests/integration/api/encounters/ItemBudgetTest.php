<?php

/*
 * This file is part of fof/scavenger-hunt.
 *
 * Copyright (c) FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

namespace FoF\ScavengerHunt\Tests\integration\api\encounters;

use Carbon\Carbon;
use Flarum\Discussion\Discussion;
use Flarum\Post\Post;
use Flarum\Testing\integration\RetrievesAuthorizedUsers;
use Flarum\Testing\integration\TestCase;
use FoF\ScavengerHunt\Lookup\ItemBudget;
use FoF\ScavengerHunt\Setting;
use FoF\ScavengerHunt\Tests\integration\InteractsWithHunts;
use Illuminate\Contracts\Cache\Repository;
use PHPUnit\Framework\Attributes\Test;

class ItemBudgetTest extends TestCase
{
    use RetrievesAuthorizedUsers;
    use InteractsWithHunts;

    protected function setUp(): void
    {
        parent::setUp();

        $this->extension('fof-scavenger-hunt');
        $this->setting(Setting::MAX_PARTS_PER_PAGE, 5);

        $this->prepareDatabase([
            'users' => [$this->normalUser()],
            Discussion::class => [
                ['id' => 1, 'title' => 'Snow talk', 'user_id' => 2, 'first_post_id' => 1, 'comment_count' => 1],
                ['id' => 2, 'title' => 'Other talk', 'user_id' => 2, 'first_post_id' => 2, 'comment_count' => 1],
            ],
            Post::class => [
                ['id' => 1, 'discussion_id' => 1, 'user_id' => 2, 'type' => 'comment', 'content' => '<t><p>a</p></t>', 'number' => 1],
                ['id' => 2, 'discussion_id' => 2, 'user_id' => 2, 'type' => 'comment', 'content' => '<t><p>b</p></t>', 'number' => 1],
            ],
            'fof_scavenger_hunts' => [$this->huntRow()],
            'fof_scavenger_parts' => [
                $this->partRow(['id' => 1, 'name' => 'In the list item of discussion 1']),
                $this->partRow(['id' => 2, 'name' => 'In the hero of discussion 2', 'sort' => 1]),
            ],
            'fof_scavenger_locations' => [
                $this->locationRow(['id' => 1, 'part_id' => 1, 'spot' => 'discussionList.item', 'context_type' => 'discussion', 'context_id' => 1]),
                $this->locationRow(['id' => 2, 'part_id' => 2, 'spot' => 'discussion.hero', 'context_type' => 'discussion', 'context_id' => 2]),
            ],
        ]);
    }

    /**
     * Today's count of different discussions member 2 reported in spots not tied to their page.
     */
    protected function spend(array $ids): void
    {
        $key = 'fof-scavenger-hunt.items.'.sha1('user:2|discussion').'.'.Carbon::now()->format('Ymd');

        $this->app()->getContainer()->make(Repository::class)->put($key, array_fill_keys($ids, true), 3600);
    }

    protected function partIds(string $route, array $spots, array $params = []): array
    {
        return array_map(fn (array $encounter) => $encounter['relationships']['part']['data']['id'], $this->body($this->lookup(2, $route, $spots, $params))['data']);
    }

    #[Test]
    public function once_the_daily_budget_is_spent_new_list_items_are_ignored(): void
    {
        $this->spend(range(1001, 1000 + ItemBudget::DAILY_ITEMS));

        $this->assertSame([], $this->partIds('index', [['spot' => 'discussionList.item', 'contextType' => 'discussion', 'contextId' => 1]]));
    }

    #[Test]
    public function items_already_counted_today_are_still_checked(): void
    {
        $this->spend([1, ...range(1001, 999 + ItemBudget::DAILY_ITEMS)]);

        $this->assertSame(['1'], $this->partIds('index', [['spot' => 'discussionList.item', 'contextType' => 'discussion', 'contextId' => 1]]));
    }

    #[Test]
    public function within_the_budget_items_are_checked_and_counted(): void
    {
        $this->assertSame(['1'], $this->partIds('index', [['spot' => 'discussionList.item', 'contextType' => 'discussion', 'contextId' => 1]]));

        $key = 'fof-scavenger-hunt.items.'.sha1('user:2|discussion').'.'.Carbon::now()->format('Ymd');
        $this->assertSame([1 => true], $this->app()->getContainer()->make(Repository::class)->get($key));
    }

    #[Test]
    public function spots_tied_to_their_page_do_not_use_the_budget(): void
    {
        $this->spend(range(1001, 1000 + ItemBudget::DAILY_ITEMS));

        $this->assertSame(['2'], $this->partIds('discussion', [['spot' => 'discussion.hero', 'contextType' => 'discussion', 'contextId' => 2]], ['id' => '2-other-talk']));
    }

    #[Test]
    public function while_another_lookup_is_counting_list_items_are_ignored_rather_than_counted_twice(): void
    {
        $key = 'fof-scavenger-hunt.items.'.sha1('user:2|discussion').'.'.Carbon::now()->format('Ymd');
        $lock = $this->app()->getContainer()->make(Repository::class)->getStore()->lock("$key.lock", 30);
        $this->assertTrue($lock->get());

        try {
            $this->assertSame([], $this->partIds('index', [['spot' => 'discussionList.item', 'contextType' => 'discussion', 'contextId' => 1]]));
        } finally {
            $lock->release();
        }

        $this->assertSame(['1'], $this->partIds('index', [['spot' => 'discussionList.item', 'contextType' => 'discussion', 'contextId' => 1]]));
    }
}
