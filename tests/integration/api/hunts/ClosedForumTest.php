<?php

/*
 * This file is part of fof/scavenger-hunt.
 *
 * Copyright (c) FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

namespace FoF\ScavengerHunt\Tests\integration\api\hunts;

use Carbon\Carbon;
use Flarum\Group\Group;
use Flarum\Group\PermissionCache;
use Flarum\Testing\integration\RetrievesAuthorizedUsers;
use Flarum\Testing\integration\TestCase;
use FoF\ScavengerHunt\Tests\integration\InteractsWithHunts;
use PHPUnit\Framework\Attributes\Test;

/**
 * A forum whose admin has taken "View forum" away from guests shows them nothing of its hunts.
 */
class ClosedForumTest extends TestCase
{
    use RetrievesAuthorizedUsers;
    use InteractsWithHunts;

    protected function setUp(): void
    {
        parent::setUp();

        $this->extension('fof-scavenger-hunt');

        $this->prepareDatabase([
            'users' => [$this->normalUser()],
            'fof_scavenger_hunts' => [$this->huntRow(['description' => 'Look around!'])],
            'fof_scavenger_parts' => [$this->partRow(['hint' => 'Near the top'])],
            'fof_scavenger_locations' => [$this->locationRow(['spot' => 'page.corner'])],
            'fof_scavenger_completions' => [['hunt_id' => 1, 'user_id' => 2, 'completed_at' => Carbon::now()->toDateTimeString()]],
        ]);
    }

    protected function closeToGuests(): void
    {
        // Guest permissions apply to everyone, so a closed forum grants "View forum" to members instead.
        $this->database()->table('group_permission')->where('group_id', Group::GUEST_ID)->where('permission', 'viewForum')->delete();
        $this->database()->table('group_permission')->insert(['group_id' => Group::MEMBER_ID, 'permission' => 'viewForum']);
        $this->app()->getContainer()->make(PermissionCache::class)->flush();
    }

    protected function guestGet(string $path, array $query = []): array
    {
        $response = $this->send($this->request('GET', $path)->withQueryParams($query));

        $this->assertEquals(200, $response->getStatusCode(), (string) $response->getBody());

        return $this->body($response);
    }

    #[Test]
    public function guests_see_hunts_on_an_open_forum(): void
    {
        $this->assertCount(1, $this->guestGet('/api/scavenger-hunts')['data']);
        $this->assertCount(1, $this->guestGet('/api/scavenger-hunt-completions')['data']);
        $this->assertCount(1, $this->guestGet('/api')['data']['attributes']['scavengerHunts']);
        $this->assertCount(1, $this->body($this->lookup(null, 'index', [['spot' => 'page.corner']]))['data']);
    }

    #[Test]
    public function guests_see_nothing_when_they_cannot_view_the_forum(): void
    {
        $this->closeToGuests();

        $this->assertSame([], $this->guestGet('/api/scavenger-hunts')['data']);
        $this->assertSame([], $this->guestGet('/api/scavenger-hunt-completions')['data']);
        $this->assertSame([], $this->guestGet('/api')['data']['attributes']['scavengerHunts']);
        $this->assertSame([], $this->body($this->lookup(null, 'index', [['spot' => 'page.corner']]))['data']);

        $response = $this->send($this->request('GET', '/api/scavenger-hunts/snowman', ['queryParams' => ['include' => 'parts']]));
        $this->assertEquals(404, $response->getStatusCode());
    }

    #[Test]
    public function members_still_play_on_a_forum_closed_to_guests(): void
    {
        $this->closeToGuests();

        $this->assertCount(1, $this->body($this->lookup(2, 'index', [['spot' => 'page.corner']]))['data']);
    }
}
