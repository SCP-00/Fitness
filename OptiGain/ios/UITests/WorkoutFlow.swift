import XCTest

final class WorkoutFlow: XCTestCase {
    func testDemoLifecycle() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        func visible(_ element: XCUIElement) {
            for _ in 0..<5 {
                if element.waitForExistence(timeout: 1) && element.isHittable { return }
                app.swipeUp()
            }
            XCTAssertTrue(element.isHittable, element.debugDescription)
        }
        func tap(_ title: String) {
            let button = app.buttons[title].firstMatch
            visible(button)
            button.tap()
        }
        func capture(_ name: String) {
            let image = XCTAttachment(screenshot: app.screenshot())
            image.name = name
            image.lifetime = .keepAlways
            add(image)
        }
        let demo = app.buttons["Probar una sesión de ejemplo"]
        XCTAssertTrue(demo.waitForExistence(timeout: 20))
        capture("Inicio")
        demo.tap()
        let before = app.staticTexts["0 de 5 series efectivas"]
        XCTAssertTrue(before.waitForExistence(timeout: 5))
        capture("Dominadas")
        tap("Solo calentamiento")
        XCTAssertTrue(app.buttons["Deshacer última serie"].waitForExistence(timeout: 5))
        XCTAssertTrue(before.exists)
        tap("Registrar serie efectiva")
        let after = app.staticTexts["1 de 5 series efectivas"]
        app.swipeDown()
        XCTAssertTrue(after.waitForExistence(timeout: 5))
        capture("Descanso")
        tap("Deshacer última serie")
        XCTAssertTrue(before.waitForExistence(timeout: 5))
        tap("Cerrar")
        tap("Salir y descartar ejemplo")
        XCTAssertTrue(demo.waitForExistence(timeout: 5))
        app.terminate()
        app.launch()
        XCTAssertTrue(demo.waitForExistence(timeout: 10))
        XCTAssertFalse(after.exists)
        tap("Salud y descanso")
        let read = app.buttons["Consultar Salud"]
        let offline = app.staticTexts["Salud no está disponible en este dispositivo."]
        XCTAssertTrue(read.waitForExistence(timeout: 4) || offline.waitForExistence(timeout: 2))
        XCTAssertTrue(app.alerts.count == 0)
        capture("Salud")
        // Leave before requesting any private permissions or viewing samples.
    }
}
