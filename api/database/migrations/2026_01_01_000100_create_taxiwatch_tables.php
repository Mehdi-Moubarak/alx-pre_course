<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('taxis', function (Blueprint $table) {
            $table->id();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('label');
            $table->string('plate');
            $table->string('license_number')->nullable(); // numéro d'agrément (grima)
            $table->string('device_id')->unique();         // identifiant envoyé par le boîtier
            $table->string('device_key');                  // secret partagé du boîtier

            // Dernière position connue
            $table->decimal('last_lat', 10, 7)->nullable();
            $table->decimal('last_lng', 10, 7)->nullable();
            $table->float('last_speed')->nullable();
            $table->string('last_meter_status', 10)->nullable();
            $table->decimal('last_fare', 8, 2)->nullable();
            $table->dateTime('last_seen_at')->nullable();

            // État interne de la détection (machine à états par taxi)
            $table->unsignedBigInteger('open_trip_id')->nullable();
            $table->double('free_seg_km')->default(0);
            $table->dateTime('free_seg_started_at')->nullable();
            $table->boolean('free_seg_from_stop')->default(false);
            $table->dateTime('stop_since')->nullable();
            $table->boolean('stop_counted')->default(false);

            $table->timestamps();
        });

        Schema::create('drivers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->string('name');
            $table->string('phone')->nullable();
            $table->string('permit_number')->nullable(); // permis de confiance
            $table->boolean('active')->default(true);
            $table->timestamps();
        });

        Schema::create('shifts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('taxi_id')->constrained()->cascadeOnDelete();
            $table->foreignId('driver_id')->constrained()->cascadeOnDelete();
            $table->dateTime('starts_at');
            $table->dateTime('ends_at');
            $table->decimal('declared_amount', 8, 2)->nullable(); // montant remis par le chauffeur
            $table->string('declared_note')->nullable();
            $table->dateTime('declared_at')->nullable();
            $table->timestamps();
            $table->index(['taxi_id', 'starts_at']);
        });

        Schema::create('telemetry', function (Blueprint $table) {
            $table->id();
            $table->foreignId('taxi_id')->constrained()->cascadeOnDelete();
            $table->dateTime('recorded_at');
            $table->decimal('lat', 10, 7);
            $table->decimal('lng', 10, 7);
            $table->float('speed');
            $table->string('meter_status', 10);
            $table->decimal('current_fare', 8, 2)->default(0);
            $table->index(['taxi_id', 'recorded_at']);
        });

        Schema::create('trips', function (Blueprint $table) {
            $table->id();
            $table->foreignId('taxi_id')->constrained()->cascadeOnDelete();
            $table->foreignId('driver_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('shift_id')->nullable()->constrained()->nullOnDelete();
            $table->string('status', 20)->default('in_progress'); // in_progress | completed
            $table->dateTime('started_at');
            $table->dateTime('ended_at')->nullable();
            $table->double('distance_km')->default(0);
            $table->unsignedInteger('duration_s')->default(0);
            $table->unsignedInteger('waiting_s')->default(0);
            $table->decimal('fare', 8, 2)->default(0);          // montant affiché par le compteur
            $table->decimal('expected_fare', 8, 2)->nullable(); // montant théorique selon le tarif
            $table->boolean('night')->default(false);
            $table->string('end_reason', 30)->nullable();        // normal | meter_off_moving
            $table->json('route')->nullable();                   // [[lat, lng], ...]
            $table->timestamps();
            $table->index(['taxi_id', 'started_at']);
            $table->index(['driver_id', 'started_at']);
        });

        Schema::create('alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('taxi_id')->constrained()->cascadeOnDelete();
            $table->foreignId('driver_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('trip_id')->nullable()->constrained()->nullOnDelete();
            $table->string('type', 40);      // meter_off_movement | meter_off_mid_trip | data_gap | low_fare
            $table->string('severity', 10);  // low | medium | high
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->dateTime('started_at');
            $table->dateTime('ended_at')->nullable();
            $table->string('status', 20)->default('open'); // open | resolved
            $table->dateTime('resolved_at')->nullable();
            $table->string('resolution_note')->nullable();
            $table->timestamps();
            $table->index(['taxi_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('alerts');
        Schema::dropIfExists('trips');
        Schema::dropIfExists('telemetry');
        Schema::dropIfExists('shifts');
        Schema::dropIfExists('drivers');
        Schema::dropIfExists('taxis');
    }
};
