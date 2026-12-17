<?php

/*
 * This file is part of fof/scavenger-hunt.
 *
 * Copyright (c) FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

namespace FoF\ScavengerHunt\Tests\integration;

use Carbon\Carbon;
use Illuminate\Contracts\Filesystem\Filesystem;
use Intervention\Image\Drivers\Gd\Driver;
use Intervention\Image\ImageManager;
use Laminas\Diactoros\UploadedFile;
use Psr\Http\Message\ResponseInterface;

/**
 * Asset fixtures and the upload request. Files on the assets disk outlive the test's
 * database transaction, so tests using this call `removeAssetFiles()` in tearDown.
 */
trait InteractsWithAssets
{
    /**
     * @var list<string>
     */
    protected array $uploadTempFiles = [];

    protected function assetsDisk(): Filesystem
    {
        return $this->app()->getContainer()->make('filesystem')->disk('flarum-assets');
    }

    protected function removeAssetFiles(): void
    {
        foreach ($this->uploadTempFiles as $path) {
            @unlink($path);
        }

        $this->uploadTempFiles = [];

        $this->assetsDisk()->deleteDirectory('scavenger-hunt');
    }

    protected function assetRow(array $overrides = []): array
    {
        $id = $overrides['id'] ?? 1;

        return array_merge([
            'id' => $id,
            'path' => "scavenger-hunt/asset-$id.png",
            'name' => "Asset $id",
            'mime_type' => 'image/png',
            'width' => 20,
            'height' => 10,
            'size' => 100,
            'user_id' => 1,
            'created_at' => Carbon::now()->subMinutes(100 - $id)->toDateTimeString(),
        ], $overrides);
    }

    protected function upload(?int $userId, string $contents, string $filename = 'image.png', string $clientType = 'application/octet-stream'): ResponseInterface
    {
        $path = tempnam(sys_get_temp_dir(), 'fof-scavenger-asset-');
        file_put_contents($path, $contents);
        $this->uploadTempFiles[] = $path;

        $request = $this->request('POST', '/api/scavenger-hunt/assets', $userId === null ? [] : ['authenticatedAs' => $userId])
            ->withUploadedFiles(['file' => new UploadedFile($path, strlen($contents), UPLOAD_ERR_OK, $filename, $clientType)]);

        return $this->send($userId === null ? $request->withAttribute('bypassCsrfToken', true) : $request);
    }

    protected function rasterImage(string $type, int $width = 20, int $height = 10): string
    {
        $image = imagecreatetruecolor($width, $height);
        imagefill($image, 0, 0, (int) imagecolorallocate($image, 200, 40, 40));

        ob_start();

        match ($type) {
            'png' => imagepng($image),
            'jpeg' => imagejpeg($image),
            'gif' => imagegif($image),
            'webp' => imagewebp($image),
            'bmp' => imagebmp($image),
        };

        return (string) ob_get_clean();
    }

    protected function animatedGif(int $width, int $height, int $frames): string
    {
        $manager = new ImageManager(Driver::class);

        return (string) $manager->animate(function ($animation) use ($width, $height, $frames) {
            for ($i = 0; $i < $frames; $i++) {
                $animation->add((new ImageManager(Driver::class))->create($width, $height)->fill(sprintf('#%02x0000', $i * 20 % 256)), 0.1);
            }
        })->toGif();
    }

    /**
     * A GIF whose canvas is $width × $height but whose only frame declares itself $frameWidth × $frameHeight.
     */
    protected function oversizedFrameGif(int $width, int $height, int $frameWidth, int $frameHeight): string
    {
        $gif = (string) (new ImageManager(Driver::class))->create($width, $height)->toGif();
        $offset = strpos($gif, "\x2C", 13);

        return substr_replace($gif, pack('vv', $frameWidth, $frameHeight), $offset + 5, 4);
    }

    /**
     * A 1 × 1 GIF of $frames 1 × 1 frames: tiny on disk, but each frame costs a decoder memory of its own.
     */
    protected function tinyFramesGif(int $frames): string
    {
        $frame = "\x21\xf9\x04\x04\x0a\x00\x00\x00".','.pack('v4', 0, 0, 1, 1)."\x00\x02\x02\x44\x01\x00";

        return 'GIF89a'.pack('v2', 1, 1)."\x80\x00\x00\xff\x00\x00\x00\x00\x00".str_repeat($frame, $frames).';';
    }

    /**
     * An animated WebP container of $frames frame headers, enough to be measured without image data.
     *
     * @see https://developers.google.com/speed/webp/docs/riff_container#animation
     */
    protected function animatedWebp(int $width, int $height, int $frames): string
    {
        $size = substr(pack('V', $width - 1), 0, 3).substr(pack('V', $height - 1), 0, 3);
        $chunk = fn (string $type, string $data) => $type.pack('V', strlen($data)).$data;

        $body = 'WEBP'
            .$chunk('VP8X', "\x02\x00\x00\x00".$size)
            .$chunk('ANIM', str_repeat("\x00", 6))
            .str_repeat($chunk('ANMF', str_repeat("\x00", 6).$size."\x64\x00\x00\x00"), $frames);

        return 'RIFF'.pack('V', strlen($body)).$body;
    }

    /**
     * A PNG of a header only: enough for its size to be read, not for it to be decoded.
     */
    protected function pngHeader(int $width, int $height): string
    {
        $ihdr = 'IHDR'.pack('NNCCCCC', $width, $height, 8, 2, 0, 0, 0);

        return "\x89PNG\r\n\x1a\n".pack('N', 13).$ihdr.pack('N', crc32($ihdr));
    }
}
