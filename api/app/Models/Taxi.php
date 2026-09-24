<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Taxi extends Model
{
    protected $guarded = ['id'];

    protected $hidden = [
        'device_key', 'open_trip_id', 'free_seg_km', 'free_seg_started_at',
        'free_seg_from_stop', 'stop_since', 'stop_counted',
    ];

    protected function casts(): array
    {
        return [
            'last_lat' => 'float',
            'last_lng' => 'float',
            'last_speed' => 'float',
            'last_fare' => 'float',
            'last_seen_at' => 'datetime',
            'free_seg_started_at' => 'datetime',
            'free_seg_from_stop' => 'boolean',
            'stop_since' => 'datetime',
            'stop_counted' => 'boolean',
        ];
    }

    public function scopeOwnedBy(Builder $query, User $user): Builder
    {
        return $query->where('owner_id', $user->id);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function shifts(): HasMany
    {
        return $this->hasMany(Shift::class);
    }

    public function trips(): HasMany
    {
        return $this->hasMany(Trip::class);
    }

    public function alerts(): HasMany
    {
        return $this->hasMany(Alert::class);
    }

    public function openTrip(): BelongsTo
    {
        return $this->belongsTo(Trip::class, 'open_trip_id');
    }

    /** Équipe (chauffeur) en service à un instant donné. */
    public function shiftAt($moment): ?Shift
    {
        return $this->shifts()
            ->where('starts_at', '<=', $moment)
            ->where('ends_at', '>', $moment)
            ->with('driver')
            ->first();
    }

    public function isOnline(): bool
    {
        return $this->last_seen_at !== null
            && $this->last_seen_at->gt(now()->subSeconds(config('taxiwatch.detection.data_gap_seconds')));
    }
}
