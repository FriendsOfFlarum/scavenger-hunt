<?php

/*
 * This file is part of fof/scavenger-hunt.
 *
 * Copyright (c) FriendsOfFlarum.
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Database\Schema\Builder;

// Claimed Encounters are claim-speed evidence, so moving or deleting a Location must not delete them.
return [
    'up' => function (Builder $schema) {
        $schema->table('fof_scavenger_encounters', function (Blueprint $table) {
            $table->dropForeign(['location_id']);
        });

        $schema->table('fof_scavenger_encounters', function (Blueprint $table) {
            $table->unsignedInteger('location_id')->nullable()->change();
            $table->foreign('location_id')->references('id')->on('fof_scavenger_locations')->nullOnDelete();
        });
    },

    'down' => function (Builder $schema) {
        $schema->getConnection()->table('fof_scavenger_encounters')->whereNull('location_id')->delete();

        $schema->table('fof_scavenger_encounters', function (Blueprint $table) {
            $table->dropForeign(['location_id']);
        });

        $schema->table('fof_scavenger_encounters', function (Blueprint $table) {
            $table->unsignedInteger('location_id')->nullable(false)->change();
            $table->foreign('location_id')->references('id')->on('fof_scavenger_locations')->cascadeOnDelete();
        });
    },
];
