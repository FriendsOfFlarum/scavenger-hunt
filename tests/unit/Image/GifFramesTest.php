<?php

/*
 * This file is part of fof/scavenger-hunt.
 *
 * Copyright (c) FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

namespace FoF\ScavengerHunt\Tests\unit\Image;

use FoF\ScavengerHunt\Image\GifFrames;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\ImageManager;
use PHPUnit\Framework\Attributes\Test;
use PHPUnit\Framework\TestCase;

class GifFramesTest extends TestCase
{
    public static function animation(int $width, int $height, int $frames): string
    {
        $manager = new ImageManager(Driver::class);

        return (string) $manager->animate(function ($animation) use ($width, $height, $frames) {
            for ($i = 0; $i < $frames; $i++) {
                $animation->add((new ImageManager(Driver::class))->create($width, $height)->fill(sprintf('#%02x0000', $i * 20 % 256)), 0.1);
            }
        })->toGif();
    }

    #[Test]
    public function it_counts_the_frames_of_an_animation(): void
    {
        $this->assertSame(12, GifFrames::count(self::animation(8, 6, 12)));
    }

    #[Test]
    public function a_still_gif_has_one_frame(): void
    {
        $this->assertSame(1, GifFrames::count((string) (new ImageManager(Driver::class))->create(4, 4)->toGif()));
    }

    #[Test]
    public function anything_else_is_not_a_gif(): void
    {
        $this->assertNull(GifFrames::count('not a gif'));
        $this->assertNull(GifFrames::count("\x89PNG\r\n\x1a\n".str_repeat("\0", 20)));
    }

    #[Test]
    public function a_gif_cut_off_inside_a_frame_is_not_well_formed(): void
    {
        $gif = self::animation(8, 6, 3);

        $this->assertNull(GifFrames::count(substr($gif, 0, (int) (strlen($gif) * 0.6))));
    }

    /**
     * A GIF whose canvas is $width × $height but whose first frame declares itself $frameWidth × $frameHeight.
     */
    public static function oversizedFrame(int $width, int $height, int $frameWidth, int $frameHeight): string
    {
        $gif = (string) (new ImageManager(Driver::class))->create($width, $height)->toGif();
        $offset = strpos($gif, "\x2C", 13);

        return substr_replace($gif, pack('vv', $frameWidth, $frameHeight), $offset + 5, 4);
    }

    #[Test]
    public function it_reads_each_frames_position_and_size(): void
    {
        $this->assertSame([['left' => 0, 'top' => 0, 'width' => 8, 'height' => 6]], array_slice(GifFrames::frames(self::animation(8, 6, 2)), 0, 1));
        $this->assertSame(['left' => 0, 'top' => 0, 'width' => 60000, 'height' => 60000], GifFrames::frames(self::oversizedFrame(1, 1, 60000, 60000))[0]);
    }
}
