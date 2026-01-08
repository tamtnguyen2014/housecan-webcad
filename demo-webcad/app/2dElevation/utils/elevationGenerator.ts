export interface Point {
    x: number;
    y: number;
}

export interface ElevationData {
    settings: {
        style: 'shed' | 'gable' | 'hip' | 'flat';
        rise: number; // Base height (wall height)
        run: number; // Slope height (roof peak additional height)
        shedDirection?: 'up' | 'down' | 'left' | 'right';
        overhang?: number;
    };
    polygon: Point[];
}

export class ElevationGenerator {
    public static readonly ROOF_THICKNESS = 150; // Visual thickness of roof slab

    /**
     * Generates line drawing paths for different elevations
     */
    static generateElevationPaths(data: ElevationData, view: 'front' | 'back' | 'left' | 'right') {
        const { style, rise, run, shedDirection } = data.settings;
        // Convert polygon from meters (3D grid units) to millimeters to match rise/run
        const polygon = data.polygon.map(p => ({ x: p.x * 1000, y: p.y * 1000 }));

        // Simplify for Demo: Assuming rectangular bounds for projection
        // Real implementation would project points onto the view plane
        const bounds = this.getBounds(polygon);
        const width = bounds.maxX - bounds.minX;
        const depth = bounds.maxY - bounds.minY;

        // Calculate heights in mm (visual scale)
        // 2D drawing usually fits in canvas, so we might need scaling
        // Let's return logical coordinates in mm, let the viewer handle scaling

        const lines: { x1: number, y1: number, x2: number, y2: number, type: 'outline' | 'detail' | 'hidden' }[] = [];

        // Base Box (House Walls)
        // For elevation, X is horizontal, Y is vertical (height)

        let viewWidth = 0;
        let groundY = 0;
        let wallHeight = rise; // "Rise" from the 3D page input seems to be used as Base Height in 3D logic
        // Wait, in 3D page: 
        // riseHeight = riseValue (Base Height)
        // runHeight = runValue (Slope Height)
        const roofHeight = run;

        // Map View to Dimensions
        switch (view) {
            case 'front': // South (usually looking 'up' or from bottom) - Width is X-axis
            case 'back':  // North - Width is X-axis
                viewWidth = width;
                break;
            case 'left':  // West - Width is Y-axis (depth)
            case 'right': // East - Width is Y-axis (depth)
                viewWidth = depth;
                break;
        }

        // 1. Draw Ground Line
        lines.push({ x1: -viewWidth * 0.1, y1: groundY, x2: viewWidth * 1.1, y2: groundY, type: 'outline' });

        // 2. Draw Main Walls (Rectangle)
        // Shed draws its own custom walls due to slope.
        if (style !== 'shed') {
            lines.push({ x1: 0, y1: groundY, x2: 0, y2: wallHeight, type: 'outline' }); // Left Wall
            lines.push({ x1: viewWidth, y1: groundY, x2: viewWidth, y2: wallHeight, type: 'outline' }); // Right Wall
            lines.push({ x1: 0, y1: groundY, x2: viewWidth, y2: groundY, type: 'outline' }); // Bottom
            lines.push({ x1: 0, y1: wallHeight, x2: viewWidth, y2: wallHeight, type: 'detail' }); // Top of wall / Eave line
        }

        // 3. Draw Roof based on Style
        if (style === 'shed') {
            this.generateShedRoof(lines, viewWidth, wallHeight, roofHeight, shedDirection || 'up', view, data.settings.overhang || 400);
        } else if (style === 'gable') {
            this.generateGableRoof(lines, viewWidth, wallHeight, roofHeight, view);
        }
        // TODO: Hip

        // Construction lines for visualize Run/Rise
        // 1. Rise Level (Base Line) - dashed
        lines.push({ x1: -viewWidth * 0.1, y1: wallHeight, x2: viewWidth * 1.1, y2: wallHeight, type: 'hidden' });

        // // 2. Run Box (Bounding Box of the roof part) - dashed
        lines.push({ x1: 0, y1: wallHeight, x2: 0, y2: wallHeight + roofHeight, type: 'hidden' });
        lines.push({ x1: viewWidth, y1: wallHeight, x2: viewWidth, y2: wallHeight + roofHeight, type: 'hidden' });
        lines.push({ x1: 0, y1: wallHeight + roofHeight, x2: viewWidth, y2: wallHeight + roofHeight, type: 'hidden' });

        return { lines, width: viewWidth, height: wallHeight + roofHeight };
    }

    private static getBounds(polygon: Point[]) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        polygon.forEach(p => {
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
        });
        return { minX, maxX, minY, maxY };
    }

    private static generateShedRoof(
        lines: any[],
        width: number,
        wallBaseH: number,
        roofH: number,
        direction: string,
        view: string,
        overhang: number = 0
    ) {
        // Architectural Mapping
        // View: 'front' (South), 'back' (North), 'left' (West), 'right' (East)
        // High Side Logic based on Direction:
        // 'down' -> High at Top (North/MinY)
        // 'up' -> High at Bottom (South/MaxY)
        // 'left' -> High at Right (East/MaxX) (Flows Left/West)
        // 'right' -> High at Left (West/MinX) (Flows Right/East)

        let highInView = ''; // 'left', 'right', 'near', 'far' (relative to view)

        // Determine where the High Side is relative to the View
        if (view === 'front') { // Looking from South (MaxY) to North
            // Left is West, Right is East
            if (direction === 'up') highInView = 'near'; // High South (Here)
            else if (direction === 'down') highInView = 'far'; // High North (Back)
            else if (direction === 'right') highInView = 'left'; // High Left (West) - wait, right button flows right, high is left/West.
            else if (direction === 'left') highInView = 'right'; // High Right (East)
        }
        else if (view === 'back') { // Looking from North (MinY) to South
            // Left is East (MaxX) for standard projection?
            // "North Elevation" looks AT the North face. 
            // So we face South. Left is East. Right is West.
            if (direction === 'up') highInView = 'far'; // High South (Back)
            else if (direction === 'down') highInView = 'near'; // High North (Here)
            else if (direction === 'right') highInView = 'right'; // High Left/West (which is Right of view)
            else if (direction === 'left') highInView = 'left'; // High Right/East (which is Left of view)
        }
        else if (view === 'left') { // Looking from West (MinX) to East
            // Left is North (MinY). Right is South (MaxY).
            if (direction === 'up') highInView = 'right'; // High South
            else if (direction === 'down') highInView = 'left'; // High North
            else if (direction === 'right') highInView = 'near'; // High West (Here) - flows right/East?
            // Wait. 'right' button -> High Left/West. Left/West is Here. So High Here. OK.
            else if (direction === 'left') highInView = 'far'; // High East
        }
        else if (view === 'right') { // Looking from East (MaxX) to West
            // Left is South (MaxY). Right is North (MinY).
            if (direction === 'up') highInView = 'left'; // High South
            else if (direction === 'down') highInView = 'right'; // High North
            else if (direction === 'right') highInView = 'far'; // High West
            else if (direction === 'left') highInView = 'near'; // High East (Here)
        }

        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;

        // --- DRAWING LOGIC ---
        // 1. Calculate Roof Line Endpoints
        // We have overhang. Scaling ratio for roof slope.
        // If sloping Left-Right (in view):
        // Wall spans 0 to width.
        // Roof spans -overhang to width+overhang.
        // Height diff over WallWidth = roofH.
        // Slope = roofH / width.
        // Extra Height at overhang = Slope * overhang.

        // Coordinates
        const xLeftWall = 0;
        const xRightWall = width;
        const xLeftRoof = -overhang;
        const xRightRoof = width + overhang;

        let yLeftWallTop = wallBaseH;
        let yRightWallTop = wallBaseH;
        let yLeftRoofTop = wallBaseH;
        let yRightRoofTop = wallBaseH;

        if (highInView === 'left') {
            // High Left, Low Right
            yLeftWallTop += roofH;
            yRightWallTop += 0;

            const slope = roofH / width; // vertical / horizontal
            const extraH = slope * overhang;

            yLeftRoofTop = yLeftWallTop + extraH;
            yRightRoofTop = yRightWallTop - extraH;

        } else if (highInView === 'right') {
            // Low Left, High Right
            yLeftWallTop += 0;
            yRightWallTop += roofH;

            const slope = roofH / width;
            const extraH = slope * overhang;

            yLeftRoofTop = yLeftWallTop - extraH;
            yRightRoofTop = yRightWallTop + extraH;

        } else if (highInView === 'near') {
            // High Near (Flat horizontal in 2D, high)
            yLeftWallTop += roofH;
            yRightWallTop += roofH;
            yLeftRoofTop = yLeftWallTop; // Flat
            yRightRoofTop = yRightWallTop;
        } else if (highInView === 'far') {
            // High Far (Flat horizontal in 2D, low wall visible, high roof visible above)
            yLeftWallTop += 0; // Wall is low
            yRightWallTop += 0;
            yLeftRoofTop = wallBaseH + roofH; // Roof sits high
            yRightRoofTop = wallBaseH + roofH;
        }

        // 2. Draw Roof Slab
        // We need 4 points for the slab quad (Section view) OR just lines (Front view)

        // Helper to add line
        const addLine = (x1: number, y1: number, x2: number, y2: number, type: 'outline' | 'detail' = 'outline') => {
            lines.push({ x1, y1, x2, y2, type });
        };

        if (highInView === 'left' || highInView === 'right') {
            // Side View (Sloped)

            // Top Edge
            addLine(xLeftRoof, yLeftRoofTop, xRightRoof, yRightRoofTop);

            // Bottom Edge (Fascia)
            // Perpendicular thickness? Or Vertical? Simple vertical offset for sketch is okay, 
            // but perpendicular is better. Let's do simple Vertical for now or slightly better.
            // Let's do Vertical offset for simplicity of "Elevation" often used.
            // Or better: x offsets slightly to keep thickness uniform? 
            // Let's just drop Y by THICKNESS for the bottom line.

            const yLeftRoofBot = yLeftRoofTop - THICKNESS;
            const yRightRoofBot = yRightRoofTop - THICKNESS;

            addLine(xLeftRoof, yLeftRoofBot, xRightRoof, yRightRoofBot);
            addLine(xLeftRoof, yLeftRoofBot, xLeftRoof, yLeftRoofTop);
            addLine(xRightRoof, yRightRoofBot, xRightRoof, yRightRoofTop);

            // Wall Lines (Vertical)
            // Clip wall to roof bottom?
            // Determine intersection y at x=0 and x=width
            // Map x to y on the Bottom Roof Line:
            // y = m*x + c
            // slopeBot = (yRightRoofBot - yLeftRoofBot) / (xRightRoof - xLeftRoof)
            // yAt0 = yLeftRoofBot + slopeBot * (0 - xLeftRoof)
            const slopeBot = (yRightRoofBot - yLeftRoofBot) / (xRightRoof - xLeftRoof);
            const yWallLeftLimit = yLeftRoofBot + slopeBot * (0 - xLeftRoof);
            const yWallRightLimit = yLeftRoofBot + slopeBot * (width - xLeftRoof);

            addLine(0, 0, 0, Math.min(yLeftWallTop, yWallLeftLimit));
            addLine(width, 0, width, Math.min(yRightWallTop, yWallRightLimit));
            addLine(0, 0, width, 0); // Ground

        } else if (highInView === 'near') {
            // Front View (High Wall)
            // Wall blocks everything behind?
            // Roof is just a rectangle on top?
            // Overhang extends L/R.

            // Roof Rect
            addLine(xLeftRoof, yLeftRoofTop, xRightRoof, yRightRoofTop); // Top
            addLine(xLeftRoof, yLeftRoofTop - THICKNESS, xRightRoof, yRightRoofTop - THICKNESS); // Bottom
            addLine(xLeftRoof, yLeftRoofTop - THICKNESS, xLeftRoof, yLeftRoofTop); // Ends
            addLine(xRightRoof, yRightRoofTop - THICKNESS, xRightRoof, yRightRoofTop); // Ends

            // Wall
            // Wall goes up to Roof Bottom
            addLine(0, 0, 0, yLeftRoofTop - THICKNESS);
            addLine(width, 0, width, yRightRoofTop - THICKNESS);
            addLine(0, 0, width, 0);

        } else if (highInView === 'far') {
            // Back View (Low Wall visible, High Roof background)
            // We see the roof surface sloping up away from us.

            // Wall Rect (Foreground)
            addLine(0, 0, 0, wallBaseH);
            addLine(width, 0, width, wallBaseH);
            addLine(0, wallBaseH, width, wallBaseH); // Wall Top (Eave)
            addLine(0, 0, width, 0);

            // Roof (Background)
            // Roof Top Edge (Ridge)
            addLine(xLeftRoof, yLeftRoofTop, xRightRoof, yRightRoofTop);

            // Side Rakes (Connecting wall top to ridge outer edge)
            addLine(xLeftRoof, wallBaseH, xLeftRoof, yLeftRoofTop);
            addLine(xRightRoof, wallBaseH, xRightRoof, yRightRoofTop);

            // Roof Surface Hatching (Vertical Lines)
            const hatchSpacing = 300; // mm
            const startX = Math.ceil(xLeftRoof / hatchSpacing) * hatchSpacing;
            for (let x = startX; x <= xRightRoof; x += hatchSpacing) {
                // Calculate y top (on ridge)
                // y is linear from wallBaseH to yLeftRoofTop? No.
                // It's a plane. But in this view (Front/Back), the Ridge is horizontal (yLeftRoofTop == yRightRoofTop theoretically if slope is pure up/down).
                // If direction is up/down, yLeftRoofTop and yRightRoofTop are same.
                // If direction includes some twist? No, simpler.

                // Clip hatch to roof surface
                // Bottom is wallBaseH (or eave line). Top is Ridge.
                if (x >= 0 && x <= width) {
                    addLine(x, wallBaseH, x, yLeftRoofTop, 'detail');
                } else {
                    // Overhang area
                    addLine(x, wallBaseH, x, yLeftRoofTop, 'detail');
                }
            }
        }
    }

    private static generateGableRoof(lines: any[], width: number, wallBaseH: number, roofH: number, view: string) {
        // Simple Gable assumption: Peak runs Left-Right or Front-Back?
        // Usually long-axis. Let's assume Ridge is horizontal (Left-Right) for Front View.

        const THICKNESS = ElevationGenerator.ROOF_THICKNESS;
        const mid = width / 2;
        const slope = roofH / mid;
        const angle = Math.atan(slope);
        const vOffset = THICKNESS / Math.cos(angle); // Vertical offset for perpendicular thickness

        if (view === 'front' || view === 'back') {
            const peakH = wallBaseH + roofH;

            // Bottom Surface (Structure)
            lines.push({ x1: 0, y1: wallBaseH, x2: mid, y2: peakH, type: 'outline' });
            lines.push({ x1: mid, y1: peakH, x2: width, y2: wallBaseH, type: 'outline' });

            // Top Surface (Finish)
            lines.push({ x1: 0, y1: wallBaseH + vOffset, x2: mid, y2: peakH + vOffset, type: 'outline' });
            lines.push({ x1: mid, y1: peakH + vOffset, x2: width, y2: wallBaseH + vOffset, type: 'outline' });

            // Fascia Ends
            lines.push({ x1: 0, y1: wallBaseH, x2: 0, y2: wallBaseH + vOffset, type: 'outline' });
            lines.push({ x1: width, y1: wallBaseH, x2: width, y2: wallBaseH + vOffset, type: 'outline' });

        } else {
            // Rectangular Side
            const peakH = wallBaseH + roofH;
            const topH = peakH + vOffset;

            // Outline Box
            lines.push({ x1: 0, y1: wallBaseH, x2: 0, y2: topH, type: 'outline' });
            lines.push({ x1: width, y1: wallBaseH, x2: width, y2: topH, type: 'outline' });
            lines.push({ x1: 0, y1: topH, x2: width, y2: topH, type: 'outline' });

            // Fascia Line Detail (Eave thickness visible on side)
            lines.push({ x1: 0, y1: wallBaseH + vOffset, x2: width, y2: wallBaseH + vOffset, type: 'detail' });
        }
    }
}
