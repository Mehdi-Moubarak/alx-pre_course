<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Driver;
use Illuminate\Http\Request;

class DriverController extends Controller
{
    public function index(Request $request)
    {
        return Driver::ownedBy($request->user())->orderBy('name')->get();
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'phone' => 'nullable|string|max:30',
            'permit_number' => 'nullable|string|max:50',
        ]);

        return Driver::create($data + ['owner_id' => $request->user()->id]);
    }
}
