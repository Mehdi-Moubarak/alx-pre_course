<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Un boîtier envoie 12 points/min ; la marge couvre le renvoi d'un tampon hors-ligne.
        RateLimiter::for('telemetry', fn (Request $request) => Limit::perMinute(1200)
            ->by($request->header('X-Device-Key') ?: $request->ip()));
    }
}
