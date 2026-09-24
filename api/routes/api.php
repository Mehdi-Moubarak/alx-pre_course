<?php

use App\Http\Controllers\Api\AlertController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DriverController;
use App\Http\Controllers\Api\OverviewController;
use App\Http\Controllers\Api\RevenueController;
use App\Http\Controllers\Api\ShiftController;
use App\Http\Controllers\Api\TaxiController;
use App\Http\Controllers\Api\TelemetryController;
use App\Http\Controllers\Api\TripController;
use Illuminate\Support\Facades\Route;

// Boîtiers embarqués (clé d'appareil dans l'en-tête X-Device-Key)
Route::post('/telemetry', [TelemetryController::class, 'store'])->middleware('throttle:telemetry');

// Propriétaires
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:10,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/overview', OverviewController::class);

    Route::get('/taxis', [TaxiController::class, 'index']);
    Route::get('/taxis/{taxi}', [TaxiController::class, 'show']);

    Route::get('/trips', [TripController::class, 'index']);
    Route::get('/trips/{trip}', [TripController::class, 'show']);

    Route::get('/revenue/daily', [RevenueController::class, 'daily']);

    Route::get('/drivers', [DriverController::class, 'index']);
    Route::post('/drivers', [DriverController::class, 'store']);

    Route::get('/shifts', [ShiftController::class, 'index']);
    Route::post('/shifts', [ShiftController::class, 'store']);
    Route::put('/shifts/{shift}/declaration', [ShiftController::class, 'declare']);
    Route::delete('/shifts/{shift}', [ShiftController::class, 'destroy']);

    Route::get('/alerts', [AlertController::class, 'index']);
    Route::get('/alerts/{alert}', [AlertController::class, 'show']);
    Route::post('/alerts/{alert}/resolve', [AlertController::class, 'resolve']);
});
