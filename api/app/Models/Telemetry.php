<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Telemetry extends Model
{
    protected $table = 'telemetry';

    public $timestamps = false;

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'recorded_at' => 'datetime',
            'lat' => 'float',
            'lng' => 'float',
            'speed' => 'float',
            'current_fare' => 'float',
        ];
    }

    public function taxi(): BelongsTo
    {
        return $this->belongsTo(Taxi::class);
    }
}
