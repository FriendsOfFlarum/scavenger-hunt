<?php

/*
 * This file is part of fof/scavenger-hunt.
 *
 * Copyright (c) FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

namespace FoF\ScavengerHunt\Image;

/**
 * Counts a GIF's frames from its block structure, without decoding any pixels.
 */
final class GifFrames
{
    /**
     * The number of frames, or null if the data isn't a well-formed GIF.
     */
    public static function count(string $gif): ?int
    {
        $frames = self::frames($gif);

        return $frames === null ? null : count($frames);
    }

    /**
     * Each frame's position and size as its descriptor declares them, or null if the data isn't a
     * well-formed GIF. A frame can claim to be larger than the image's canvas.
     *
     * @return list<array{left: int, top: int, width: int, height: int}>|null
     */
    public static function frames(string $gif): ?array
    {
        $length = strlen($gif);

        if ($length < 13 || ! in_array(substr($gif, 0, 6), ['GIF87a', 'GIF89a'], true)) {
            return null;
        }

        $offset = 13;
        $flags = ord($gif[10]);

        // Global colour table.
        if ($flags & 0x80) {
            $offset += 3 * (2 << ($flags & 0x07));
        }

        $frames = [];

        while ($offset < $length) {
            $block = ord($gif[$offset]);

            if ($block === 0x3B) {
                return $frames;
            }

            if ($block === 0x21) {
                // Extension: label, then data sub-blocks.
                $offset = self::skipSubBlocks($gif, $offset + 2);
            } elseif ($block === 0x2C) {
                if ($offset + 10 > $length) {
                    return null;
                }

                $frames[] = unpack('vleft/vtop/vwidth/vheight', $gif, $offset + 1);
                $flags = ord($gif[$offset + 9]);
                $offset += 10;

                // Local colour table.
                if ($flags & 0x80) {
                    $offset += 3 * (2 << ($flags & 0x07));
                }

                // LZW minimum code size, then image data sub-blocks.
                $offset = self::skipSubBlocks($gif, $offset + 1);
            } else {
                return null;
            }

            if ($offset === null) {
                return null;
            }
        }

        // No trailer: browsers still show the frames read so far.
        return $frames;
    }

    protected static function skipSubBlocks(string $gif, int $offset): ?int
    {
        $length = strlen($gif);

        while ($offset < $length) {
            $size = ord($gif[$offset]);
            $offset += 1 + $size;

            if ($size === 0) {
                return $offset;
            }
        }

        return null;
    }
}
