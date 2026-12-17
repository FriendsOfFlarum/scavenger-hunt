<?php

/*
 * This file is part of fof/scavenger-hunt.
 *
 * Copyright (c) FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

namespace FoF\ScavengerHunt\Tests\unit\Lookup;

use Flarum\User\Guest;
use Flarum\User\User;
use FoF\ScavengerHunt\Lookup\LookupThrottler;
use Laminas\Diactoros\ServerRequest;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

class IdentityTest extends TestCase
{
    protected function guestFrom(string $ip): string
    {
        return LookupThrottler::identity((new ServerRequest())->withAttribute('ipAddress', $ip), new Guest());
    }

    #[Test]
    public function members_count_by_account(): void
    {
        $user = new User();
        $user->id = 12;

        $this->assertSame('user:12', LookupThrottler::identity((new ServerRequest())->withAttribute('ipAddress', '203.0.113.5'), $user));
    }

    #[Test]
    public function ipv4_guests_count_by_address(): void
    {
        $this->assertSame('ip:203.0.113.5', $this->guestFrom('203.0.113.5'));
        $this->assertNotSame($this->guestFrom('203.0.113.5'), $this->guestFrom('203.0.113.6'));
    }

    #[Test]
    public function ipv6_guests_count_by_their_64(): void
    {
        $this->assertSame($this->guestFrom('2001:db8:1:2::1'), $this->guestFrom('2001:db8:1:2:ffff:ffff:ffff:ffff'));
        $this->assertNotSame($this->guestFrom('2001:db8:1:2::1'), $this->guestFrom('2001:db8:1:3::1'));
    }

    #[Test]
    public function an_ipv4_mapped_address_counts_as_its_ipv4_address(): void
    {
        $this->assertNotSame($this->guestFrom('::ffff:203.0.113.5'), $this->guestFrom('::ffff:203.0.113.6'));
    }
}
